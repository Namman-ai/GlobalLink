import type { SupabaseClient } from '@supabase/supabase-js';
import { CHATBOT_CONFIG } from '@/app/api/chat/_chatbot/config';
import type { ChatHistoryEntry } from '@/app/api/chat/_chatbot/validate';
import { isValidUuid } from '@/lib/api/validators';
import { createAdminClient } from '@/lib/supabase/admin';
import type { ChatOutcome, ChatSender } from '@/types/database';

/**
 * Quản lý vòng đời `chat_sessions` (hạn cố định 30 ngày) và `chat_messages` (mục 4.6.2, 4.6.7, BR18, CB03).
 * Đây là một trong hai nơi duy nhất được phép dùng `createAdminClient()` (`SUPABASE_SERVICE_ROLE_KEY`)
 * và chỉ thao tác trên `chat_sessions`, `chat_messages` cùng RPC `purge_expired_chat_sessions`.
 */
export const CHAT_SESSION_SERVICE_STATUS = 'ready' as const;
export const CHAT_SESSION_TTL_DAYS = CHATBOT_CONFIG.sessionTtlDays;
export const CHAT_SESSION_TTL_MS = CHAT_SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
export const OPPORTUNISTIC_PURGE_INTERVAL_MS = 60 * 60 * 1000;

export type ChatSessionErrorCode =
  | 'CONFIGURATION_ERROR'
  | 'INVALID_SESSION_ID'
  | 'QUERY_ERROR'
  | 'WRITE_ERROR';

export class ChatSessionError extends Error {
  readonly code: ChatSessionErrorCode;

  constructor(code: ChatSessionErrorCode, message: string) {
    super(message);
    this.name = 'ChatSessionError';
    this.code = code;
  }
}

export interface ResolvedChatSession {
  sessionId: string;
  createdAt: string;
  expiresAt: string;
  created: boolean;
  rotated: boolean;
}

export interface SessionRateMetrics {
  messagesInLastMinute: number;
  totalUserMessages: number;
}

export interface SaveTurnParams {
  sessionId: string;
  userContent: string;
  botContent: string;
  outcome: ChatOutcome;
}

export interface ChatSessionDbOptions {
  client?: SupabaseClient;
  now?: Date;
}

export interface ChatSessionStore {
  resolveOrCreateSession: (
    requestedSessionId: string | null
  ) => Promise<ResolvedChatSession>;
  getRecentHistory: (
    sessionId: string,
    options?: { maxTurns?: number; skipExpiryCheck?: boolean }
  ) => Promise<ChatHistoryEntry[]>;
  saveTurn: (params: SaveTurnParams) => Promise<void>;
  countSessionMessages: (
    sessionId: string,
    options?: { windowMs?: number }
  ) => Promise<SessionRateMetrics>;
  purgeExpiredSessions: () => Promise<number>;
  maybePurgeExpiredSessions?: (options?: {
    minIntervalMs?: number;
  }) => Promise<number | null>;
}

interface SessionRow {
  id: string;
  created_at: string;
  expires_at: string;
}

interface MessageHistoryRow {
  id: number;
  sender: ChatSender;
  content: string;
  outcome: ChatOutcome | null;
  created_at: string;
}

let lastOpportunisticPurgeAt = 0;

/**
 * Đặt lại mốc thời gian chặn chạy dọn phiên cơ hội (chỉ dùng trong kiểm thử đơn vị).
 */
export function resetOpportunisticPurgeCooldownForTest(): void {
  lastOpportunisticPurgeAt = 0;
}

/**
 * Tính thời điểm hết hạn phiên trò chuyện cố định theo TTL (mặc định 30 ngày theo BR18).
 */
export function computeSessionExpiresAt(
  now: Date = new Date(),
  ttlDays: number = CHAT_SESSION_TTL_DAYS
): string {
  const ttlMs = ttlDays * 24 * 60 * 60 * 1000;
  return new Date(now.getTime() + ttlMs).toISOString();
}

/**
 * Kiểm tra phiên trò chuyện đã hết hạn lưu trữ (`expires_at <= now`) hay chưa.
 */
export function isSessionExpired(
  expiresAt: string,
  now: Date = new Date()
): boolean {
  const parsed = Date.parse(expiresAt);
  if (Number.isNaN(parsed)) {
    return true;
  }
  return parsed <= now.getTime();
}

/**
 * Kiểm tra cấu hình môi trường phía máy chủ cho việc lưu phiên chat vào Supabase.
 */
export function isChatSessionPersistenceConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

/**
 * Chuẩn hóa nội dung tin nhắn trước khi lưu vào `chat_messages` (không rỗng, giới hạn độ dài).
 */
export function sanitizeStoredMessageContent(
  raw: string,
  maxLength: number
): string {
  if (typeof raw !== 'string') {
    return '';
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.length > maxLength) {
    return trimmed.slice(0, maxLength);
  }
  return trimmed;
}

function getConfiguredAdminClient(client?: SupabaseClient): SupabaseClient {
  if (client) {
    return client;
  }
  if (!isChatSessionPersistenceConfigured()) {
    throw new ChatSessionError(
      'CONFIGURATION_ERROR',
      'Chưa cấu hình kết nối máy chủ để lưu phiên trò chuyện.'
    );
  }
  return createAdminClient();
}

function logSafeSessionError(
  context: string,
  error: unknown
): void {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? 'UNKNOWN')
      : 'UNKNOWN';
  console.error(context, { name, code });
}

function normalizeSessionRow(row: SessionRow): SessionRow {
  return {
    id: String(row.id),
    created_at: String(row.created_at),
    expires_at: String(row.expires_at),
  };
}

async function deleteExpiredSessionById(
  client: SupabaseClient,
  sessionId: string,
  nowIso: string
): Promise<void> {
  const { error } = await client
    .from('chat_sessions')
    .delete()
    .eq('id', sessionId)
    .lte('expires_at', nowIso);

  if (error) {
    logSafeSessionError('Lỗi xóa phiên chat hết hạn (GL-49):', error);
  }
}

async function insertFreshSession(
  client: SupabaseClient,
  now: Date,
  explicitId?: string
): Promise<SessionRow> {
  const payload: { id?: string; created_at: string; expires_at: string } = {
    created_at: now.toISOString(),
    expires_at: computeSessionExpiresAt(now),
  };
  if (explicitId) {
    payload.id = explicitId;
  }

  const { data, error } = await client
    .from('chat_sessions')
    .insert(payload)
    .select('id, created_at, expires_at')
    .single();

  if (error || !data) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (explicitId && code === '23505') {
      throw Object.assign(new Error('SESSION_DUPLICATE'), { code: '23505' });
    }
    throw new ChatSessionError(
      'WRITE_ERROR',
      'Không thể khởi tạo phiên trò chuyện mới.'
    );
  }

  return normalizeSessionRow(data as SessionRow);
}

/**
 * Xác thực hoặc tạo mới phiên trò chuyện 30 ngày (`chat_sessions`).
 * - Phiên còn hạn: giữ nguyên `expires_at` (không trượt/gia hạn theo BR18).
 * - Phiên quá hạn (`expires_at <= now`): xóa ngay kèm tin nhắn (`ON DELETE CASCADE`) và cấp UUID mới (`rotated: true`).
 * - Hai yêu cầu đầu tiên đồng thời cùng UUID (`23505`): đọc lại bản ghi hiện có để xử lý an toàn.
 */
export async function resolveOrCreateSession(
  requestedSessionId: string | null,
  options: ChatSessionDbOptions = {}
): Promise<ResolvedChatSession> {
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();

  if (requestedSessionId !== null && !isValidUuid(requestedSessionId)) {
    throw new ChatSessionError(
      'INVALID_SESSION_ID',
      'Mã phiên trò chuyện không hợp lệ.'
    );
  }

  const client = getConfiguredAdminClient(options.client);

  if (requestedSessionId === null) {
    const createdRow = await insertFreshSession(client, now);
    return {
      sessionId: createdRow.id,
      createdAt: createdRow.created_at,
      expiresAt: createdRow.expires_at,
      created: true,
      rotated: false,
    };
  }

  const normalizedId = requestedSessionId.trim();

  const { data: existing, error: selectError } = await client
    .from('chat_sessions')
    .select('id, created_at, expires_at')
    .eq('id', normalizedId)
    .maybeSingle();

  if (selectError) {
    throw new ChatSessionError(
      'QUERY_ERROR',
      'Không thể kiểm tra phiên trò chuyện.'
    );
  }

  if (existing) {
    const row = normalizeSessionRow(existing as SessionRow);
    if (!isSessionExpired(row.expires_at, now)) {
      return {
        sessionId: row.id,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        created: false,
        rotated: false,
      };
    }

    await deleteExpiredSessionById(client, normalizedId, nowIso);
    const rotatedRow = await insertFreshSession(client, now);
    return {
      sessionId: rotatedRow.id,
      createdAt: rotatedRow.created_at,
      expiresAt: rotatedRow.expires_at,
      created: true,
      rotated: true,
    };
  }

  try {
    const createdRow = await insertFreshSession(client, now, normalizedId);
    return {
      sessionId: createdRow.id,
      createdAt: createdRow.created_at,
      expiresAt: createdRow.expires_at,
      created: true,
      rotated: false,
    };
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (code !== '23505') {
      throw error;
    }

    const { data: raced, error: racedError } = await client
      .from('chat_sessions')
      .select('id, created_at, expires_at')
      .eq('id', normalizedId)
      .maybeSingle();

    if (racedError || !raced) {
      throw new ChatSessionError(
        'QUERY_ERROR',
        'Không thể đồng bộ phiên trò chuyện đồng thời.'
      );
    }

    const racedRow = normalizeSessionRow(raced as SessionRow);
    if (!isSessionExpired(racedRow.expires_at, now)) {
      return {
        sessionId: racedRow.id,
        createdAt: racedRow.created_at,
        expiresAt: racedRow.expires_at,
        created: false,
        rotated: false,
      };
    }

    await deleteExpiredSessionById(client, normalizedId, nowIso);
    const rotatedRow = await insertFreshSession(client, now);
    return {
      sessionId: rotatedRow.id,
      createdAt: rotatedRow.created_at,
      expiresAt: rotatedRow.expires_at,
      created: true,
      rotated: true,
    };
  }
}

/**
 * Đọc vài lượt hội thoại gần nhất từ CSDL (`chat_messages`) theo đúng thứ tự thời gian,
 * loại bỏ phản hồi `fallback_error` và trả rỗng nếu phiên không tồn tại hoặc đã quá hạn.
 */
export async function getRecentHistory(
  sessionId: string,
  options: ChatSessionDbOptions & {
    maxTurns?: number;
    skipExpiryCheck?: boolean;
  } = {}
): Promise<ChatHistoryEntry[]> {
  if (!isValidUuid(sessionId)) {
    throw new ChatSessionError(
      'INVALID_SESSION_ID',
      'Mã phiên trò chuyện không hợp lệ.'
    );
  }

  const now = options.now ?? new Date();
  const maxTurns = options.maxTurns ?? CHATBOT_CONFIG.recentHistoryTurns;
  const maxEntries = Math.max(1, maxTurns) * 2;
  const client = getConfiguredAdminClient(options.client);
  const normalizedId = sessionId.trim();

  if (options.skipExpiryCheck !== true) {
    const { data: sessionRow, error: sessionError } = await client
      .from('chat_sessions')
      .select('id, expires_at')
      .eq('id', normalizedId)
      .maybeSingle();

    if (sessionError) {
      throw new ChatSessionError(
        'QUERY_ERROR',
        'Không thể kiểm tra hạn phiên trò chuyện.'
      );
    }

    if (
      !sessionRow ||
      isSessionExpired(String((sessionRow as { expires_at: string }).expires_at), now)
    ) {
      return [];
    }
  }

  const { data: rows, error: messagesError } = await client
    .from('chat_messages')
    .select('id, sender, content, outcome, created_at')
    .eq('session_id', normalizedId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(maxEntries * 2);

  if (messagesError) {
    throw new ChatSessionError(
      'QUERY_ERROR',
      'Không thể đọc lịch sử trò chuyện.'
    );
  }

  const chronological = [...((rows ?? []) as MessageHistoryRow[])].reverse();
  const filtered: ChatHistoryEntry[] = [];

  for (const row of chronological) {
    if (row.sender !== 'user' && row.sender !== 'bot') {
      continue;
    }
    if (row.sender === 'bot' && row.outcome === 'fallback_error') {
      continue;
    }
    const content = sanitizeStoredMessageContent(
      row.content,
      CHATBOT_CONFIG.maxAnswerLength
    );
    if (!content) {
      continue;
    }
    filtered.push({
      sender: row.sender,
      content,
    });
  }

  return filtered.length > maxEntries ? filtered.slice(-maxEntries) : filtered;
}

/**
 * Đếm số tin nhắn người dùng theo phiên để phục vụ giới hạn tần suất (sẵn sàng cho `GL-48`).
 */
export async function countSessionMessages(
  sessionId: string,
  options: ChatSessionDbOptions & { windowMs?: number } = {}
): Promise<SessionRateMetrics> {
  if (!isValidUuid(sessionId)) {
    throw new ChatSessionError(
      'INVALID_SESSION_ID',
      'Mã phiên trò chuyện không hợp lệ.'
    );
  }

  const now = options.now ?? new Date();
  const windowMs = options.windowMs ?? 60_000;
  const windowStartIso = new Date(now.getTime() - windowMs).toISOString();
  const client = getConfiguredAdminClient(options.client);
  const normalizedId = sessionId.trim();

  const [recentResult, totalResult] = await Promise.all([
    client
      .from('chat_messages')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', normalizedId)
      .eq('sender', 'user')
      .gte('created_at', windowStartIso),
    client
      .from('chat_messages')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', normalizedId)
      .eq('sender', 'user'),
  ]);

  if (recentResult.error || totalResult.error) {
    throw new ChatSessionError(
      'QUERY_ERROR',
      'Không thể kiểm tra tần suất tin nhắn của phiên.'
    );
  }

  return {
    messagesInLastMinute: recentResult.count ?? 0,
    totalUserMessages: totalResult.count ?? 0,
  };
}

/**
 * Lưu một lượt hỏi–đáp vào `chat_messages` trong một lệnh chèn lô (người dùng trước, trợ lý sau).
 */
export async function saveTurn(
  params: SaveTurnParams,
  options: ChatSessionDbOptions = {}
): Promise<void> {
  if (!isValidUuid(params.sessionId)) {
    throw new ChatSessionError(
      'INVALID_SESSION_ID',
      'Mã phiên trò chuyện không hợp lệ.'
    );
  }

  const cleanUser = sanitizeStoredMessageContent(
    params.userContent,
    CHATBOT_CONFIG.maxMessageLength
  );
  const cleanBot = sanitizeStoredMessageContent(
    params.botContent,
    CHATBOT_CONFIG.maxAnswerLength
  );

  if (!cleanUser || !cleanBot) {
    throw new ChatSessionError(
      'WRITE_ERROR',
      'Nội dung lượt hội thoại không hợp lệ để lưu trữ.'
    );
  }

  const now = options.now ?? new Date();
  const client = getConfiguredAdminClient(options.client);
  const normalizedId = params.sessionId.trim();

  const { error } = await client.from('chat_messages').insert([
    {
      session_id: normalizedId,
      sender: 'user' as ChatSender,
      content: cleanUser,
      outcome: null,
      created_at: now.toISOString(),
    },
    {
      session_id: normalizedId,
      sender: 'bot' as ChatSender,
      content: cleanBot,
      outcome: params.outcome,
      created_at: new Date(now.getTime() + 1).toISOString(),
    },
  ]);

  if (error) {
    throw new ChatSessionError(
      'WRITE_ERROR',
      'Không thể lưu nội dung cuộc trò chuyện.'
    );
  }
}

/**
 * Xóa toàn bộ phiên trò chuyện quá hạn (`expires_at <= now`); tin nhắn liên quan
 * tự động bị xóa đồng bộ qua khóa ngoại `ON DELETE CASCADE` (BR18, CB03).
 */
export async function purgeExpiredChatSessions(
  options: ChatSessionDbOptions = {}
): Promise<number> {
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const client = getConfiguredAdminClient(options.client);

  if (typeof client.rpc === 'function') {
    const { data, error } = await client.rpc('purge_expired_chat_sessions', {
      p_reference_time: nowIso,
    });

    if (!error) {
      const deleted = Number(data);
      return Number.isFinite(deleted) && deleted > 0 ? Math.trunc(deleted) : 0;
    }

    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';

    if (code !== 'PGRST202') {
      throw new ChatSessionError(
        'WRITE_ERROR',
        'Không thể dọn các phiên trò chuyện đã hết hạn.'
      );
    }
  }

  const { data: deletedRows, error: deleteError } = await client
    .from('chat_sessions')
    .delete()
    .lte('expires_at', nowIso)
    .select('id');

  if (deleteError) {
    throw new ChatSessionError(
      'WRITE_ERROR',
      'Không thể dọn các phiên trò chuyện đã hết hạn.'
    );
  }

  return Array.isArray(deletedRows) ? deletedRows.length : 0;
}

/**
 * Dọn phiên quá hạn cơ hội theo chu kỳ tối thiểu (mặc định 1 giờ/lần) để bảo đảm
 * dữ liệu hết hạn được làm sạch ngay cả khi chưa bật cron bên ngoài.
 */
export async function maybePurgeExpiredChatSessions(
  options: ChatSessionDbOptions & { minIntervalMs?: number } = {}
): Promise<number | null> {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const minIntervalMs = options.minIntervalMs ?? OPPORTUNISTIC_PURGE_INTERVAL_MS;

  if (
    lastOpportunisticPurgeAt > 0 &&
    nowMs - lastOpportunisticPurgeAt < minIntervalMs
  ) {
    return null;
  }

  lastOpportunisticPurgeAt = nowMs;

  try {
    return await purgeExpiredChatSessions({
      client: options.client,
      now,
    });
  } catch (error) {
    logSafeSessionError('Lỗi dọn phiên chat quá hạn định kỳ (GL-49):', error);
    return null;
  }
}

/**
 * Tạo đối tượng lưu trữ phiên có thể tiêm vào `handleChatPost` để tách biệt kiểm thử.
 */
export function createChatSessionStore(
  options: { client?: SupabaseClient; now?: () => Date } = {}
): ChatSessionStore {
  const getNow = () => (options.now ? options.now() : new Date());
  return {
    resolveOrCreateSession: (requestedSessionId) =>
      resolveOrCreateSession(requestedSessionId, {
        client: options.client,
        now: getNow(),
      }),
    getRecentHistory: (sessionId, historyOptions) =>
      getRecentHistory(sessionId, {
        client: options.client,
        now: getNow(),
        ...historyOptions,
      }),
    saveTurn: (params) =>
      saveTurn(params, {
        client: options.client,
        now: getNow(),
      }),
    countSessionMessages: (sessionId, countOptions) =>
      countSessionMessages(sessionId, {
        client: options.client,
        now: getNow(),
        ...countOptions,
      }),
    purgeExpiredSessions: () =>
      purgeExpiredChatSessions({
        client: options.client,
        now: getNow(),
      }),
    maybePurgeExpiredSessions: (purgeOptions) =>
      maybePurgeExpiredChatSessions({
        client: options.client,
        now: getNow(),
        ...purgeOptions,
      }),
  };
}
