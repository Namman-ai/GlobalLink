import { isValidUuid } from '@/lib/api/validators';
import type { ChatOutcome, ChatSender } from '@/types/database';

export const CHAT_WIDGET_MAX_MESSAGE_LENGTH = 500;
export const CHAT_WIDGET_RECENT_HISTORY_TURNS = 4;
export const CHAT_WIDGET_SESSION_TTL_DAYS = 30;
export const CHAT_WIDGET_SESSION_TTL_MS =
  CHAT_WIDGET_SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
export const CHAT_WIDGET_REQUEST_TIMEOUT_MS = 15_000;
export const CHAT_WIDGET_CONSULTATION_PATH = '/tu-van';
export const CHAT_SESSION_STORAGE_KEY = 'globallink.chat.session.v1';
export const CHAT_WIDGET_MAX_STORED_MESSAGES = 60;

export const CHAT_PRIVACY_NOTICE =
  'Nội dung chat được lưu tối đa 30 ngày. Đừng gửi thông tin cá nhân hoặc nhạy cảm.';

export const CHAT_WELCOME_MESSAGE =
  'Xin chào! Mình là trợ lý AI của Global Link. Bạn cần hỗ trợ gì về khóa học, học phí, lịch khai giảng hay cách đăng ký?';

const CHAT_OUTCOMES: ReadonlySet<ChatOutcome> = new Set([
  'answered',
  'no_data',
  'out_of_scope',
  'refused',
  'fallback_error',
]);

export interface ChatUiMessage {
  id: string;
  sender: ChatSender;
  content: string;
  outcome?: ChatOutcome;
  suggestConsultation?: boolean;
  consultationUrl?: string;
  isWelcome?: boolean;
}

export interface ChatSessionStorageRecord {
  sessionId: string;
  createdAt: number;
  expiresAt: number;
  messages: ChatUiMessage[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type DraftValidationResult =
  | { ok: true; trimmed: string }
  | { ok: false; code: 'EMPTY' | 'TOO_LONG'; message: string };

export type ChatRateLimitType = 'per_minute' | 'per_session' | 'ip_rate_limit';

export type ParsedChatApiResult =
  | {
      ok: true;
      reply: string;
      outcome: ChatOutcome;
      suggestConsultation: boolean;
      consultationUrl: string;
      sessionId: string;
    }
  | {
      ok: false;
      kind: 'validation' | 'rate_limited' | 'service_error';
      preserveDraft: true;
      message: string;
      suggestConsultation: boolean;
      consultationUrl?: string;
      retryAfterSeconds?: number;
      limitType?: ChatRateLimitType;
    };

export interface ClassifiedChatFetchError {
  kind: 'timeout' | 'network';
  preserveDraft: true;
  message: string;
  suggestConsultation: true;
  consultationUrl: string;
}

export interface CryptoLike {
  randomUUID?: () => string;
  getRandomValues?: (arr: Uint8Array) => Uint8Array;
}

function formatUuidV4FromBytes(bytes: Uint8Array): string {
  const cloned = new Uint8Array(bytes);
  cloned[6] = (cloned[6] & 0x0f) | 0x40;
  cloned[8] = (cloned[8] & 0x3f) | 0x80;

  const hex = Array.from(cloned, (byte) => byte.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex
    .slice(6, 8)
    .join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

/**
 * Sinh UUID v4 hợp lệ cho mã phiên trò chuyện phía trình duyệt.
 */
export function generateChatSessionId(cryptoApi?: CryptoLike): string {
  const api = cryptoApi ?? globalThis.crypto;
  if (api && typeof api.randomUUID === 'function') {
    const uuid = api.randomUUID();
    if (isValidUuid(uuid)) {
      return uuid;
    }
  }

  const bytes = new Uint8Array(16);
  if (api && typeof api.getRandomValues === 'function') {
    api.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  return formatUuidV4FromBytes(bytes);
}

export function createWelcomeMessage(): ChatUiMessage {
  return {
    id: 'welcome',
    sender: 'bot',
    content: CHAT_WELCOME_MESSAGE,
    isWelcome: true,
  };
}

export function createFreshChatSession(
  now: number = Date.now(),
  cryptoApi?: CryptoLike
): ChatSessionStorageRecord {
  return {
    sessionId: generateChatSessionId(cryptoApi),
    createdAt: now,
    expiresAt: now + CHAT_WIDGET_SESSION_TTL_MS,
    messages: [createWelcomeMessage()],
  };
}

/**
 * Chỉ cho phép điều hướng tới đường dẫn nội bộ an toàn, mặc định `/tu-van`.
 */
export function sanitizeConsultationUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') {
    return CHAT_WIDGET_CONSULTATION_PATH;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || !trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return CHAT_WIDGET_CONSULTATION_PATH;
  }
  return trimmed;
}

function isChatOutcome(value: unknown): value is ChatOutcome {
  return typeof value === 'string' && CHAT_OUTCOMES.has(value as ChatOutcome);
}

function normalizeStoredMessages(rawMessages: unknown): ChatUiMessage[] {
  if (!Array.isArray(rawMessages)) {
    return [createWelcomeMessage()];
  }

  const normalized: ChatUiMessage[] = [];
  for (let index = 0; index < rawMessages.length; index += 1) {
    const item = rawMessages[index];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }

    const candidate = item as {
      id?: unknown;
      sender?: unknown;
      content?: unknown;
      outcome?: unknown;
      suggestConsultation?: unknown;
      consultationUrl?: unknown;
      isWelcome?: unknown;
    };

    if (candidate.sender !== 'user' && candidate.sender !== 'bot') {
      continue;
    }
    if (typeof candidate.content !== 'string' || !candidate.content.trim()) {
      continue;
    }

    const message: ChatUiMessage = {
      id:
        typeof candidate.id === 'string' && candidate.id.trim()
          ? candidate.id
          : `restored-${index}`,
      sender: candidate.sender,
      content: candidate.content,
    };

    if (isChatOutcome(candidate.outcome)) {
      message.outcome = candidate.outcome;
    }
    if (typeof candidate.suggestConsultation === 'boolean') {
      message.suggestConsultation = candidate.suggestConsultation;
    }
    if (candidate.consultationUrl !== undefined) {
      message.consultationUrl = sanitizeConsultationUrl(
        candidate.consultationUrl
      );
    }
    if (candidate.isWelcome === true) {
      message.isWelcome = true;
    }

    normalized.push(message);
  }

  if (normalized.length === 0) {
    return [createWelcomeMessage()];
  }

  return normalized.slice(-CHAT_WIDGET_MAX_STORED_MESSAGES);
}

export function saveChatSession(
  storage: StorageLike | null,
  session: ChatSessionStorageRecord
): void {
  if (!storage) {
    return;
  }

  const boundedSession: ChatSessionStorageRecord = {
    sessionId: session.sessionId,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
    messages: session.messages.slice(-CHAT_WIDGET_MAX_STORED_MESSAGES),
  };

  try {
    storage.setItem(CHAT_SESSION_STORAGE_KEY, JSON.stringify(boundedSession));
  } catch {
    // Bỏ qua lỗi bộ nhớ trình duyệt (Private mode / quota) để không chặn trải nghiệm chat.
  }
}

export function loadChatSession(
  storage: StorageLike | null,
  now: number = Date.now(),
  cryptoApi?: CryptoLike
): ChatSessionStorageRecord {
  if (!storage) {
    return createFreshChatSession(now, cryptoApi);
  }

  let rawValue: string | null = null;
  try {
    rawValue = storage.getItem(CHAT_SESSION_STORAGE_KEY);
  } catch {
    return createFreshChatSession(now, cryptoApi);
  }

  if (!rawValue) {
    const fresh = createFreshChatSession(now, cryptoApi);
    saveChatSession(storage, fresh);
    return fresh;
  }

  try {
    const parsed: unknown = JSON.parse(rawValue);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid stored session shape');
    }

    const record = parsed as {
      sessionId?: unknown;
      createdAt?: unknown;
      expiresAt?: unknown;
      messages?: unknown;
    };

    if (
      typeof record.sessionId !== 'string' ||
      !isValidUuid(record.sessionId) ||
      typeof record.expiresAt !== 'number' ||
      !Number.isFinite(record.expiresAt) ||
      record.expiresAt <= now
    ) {
      try {
        storage.removeItem(CHAT_SESSION_STORAGE_KEY);
      } catch {
        // Bỏ qua lỗi xóa storage.
      }
      const fresh = createFreshChatSession(now, cryptoApi);
      saveChatSession(storage, fresh);
      return fresh;
    }

    const createdAt =
      typeof record.createdAt === 'number' && Number.isFinite(record.createdAt)
        ? record.createdAt
        : now;

    return {
      sessionId: record.sessionId.trim(),
      createdAt,
      expiresAt: record.expiresAt,
      messages: normalizeStoredMessages(record.messages),
    };
  } catch {
    try {
      storage.removeItem(CHAT_SESSION_STORAGE_KEY);
    } catch {
      // Bỏ qua lỗi xóa storage.
    }
    const fresh = createFreshChatSession(now, cryptoApi);
    saveChatSession(storage, fresh);
    return fresh;
  }
}

export function resetChatSession(
  storage: StorageLike | null,
  now: number = Date.now(),
  cryptoApi?: CryptoLike
): ChatSessionStorageRecord {
  const fresh = createFreshChatSession(now, cryptoApi);
  saveChatSession(storage, fresh);
  return fresh;
}

export function validateChatDraft(rawInput: string): DraftValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      code: 'EMPTY',
      message: 'Vui lòng nhập nội dung câu hỏi.',
    };
  }

  if (trimmed.length > CHAT_WIDGET_MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      code: 'TOO_LONG',
      message: `Tin nhắn quá dài (tối đa ${CHAT_WIDGET_MAX_MESSAGE_LENGTH} ký tự). Bạn hãy rút gọn hoặc chia câu hỏi thành từng phần rồi gửi lại.`,
    };
  }

  return { ok: true, trimmed };
}

export function buildRecentHistoryPayload(
  messages: ChatUiMessage[]
): Array<{ sender: ChatSender; content: string }> {
  const maxEntries = CHAT_WIDGET_RECENT_HISTORY_TURNS * 2;
  const eligible: Array<{ sender: ChatSender; content: string }> = [];

  for (const msg of messages) {
    if (msg.isWelcome) {
      continue;
    }
    if (msg.sender === 'bot' && msg.outcome === 'fallback_error') {
      continue;
    }
    const content = msg.content.trim();
    if (!content) {
      continue;
    }
    eligible.push({
      sender: msg.sender,
      content,
    });
  }

  return eligible.length > maxEntries ? eligible.slice(-maxEntries) : eligible;
}

export function buildChatApiRequestBody(params: {
  message: string;
  sessionId: string;
  messages: ChatUiMessage[];
}) {
  return {
    message: params.message,
    sessionId: params.sessionId,
    recentHistory: buildRecentHistoryPayload(params.messages),
  };
}

export function parseChatApiResponse(
  status: number,
  body: unknown,
  fallbackSessionId: string
): ParsedChatApiResult {
  const payload =
    body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;

  if (status === 429) {
    const serverError =
      payload && typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Bạn đang gửi tin quá nhanh. Vui lòng đợi một chút rồi gửi lại.';
    const suggestConsultation =
      typeof payload?.suggestConsultation === 'boolean'
        ? payload.suggestConsultation
        : false;
    const rawRetryAfter = payload?.retryAfterSeconds;
    const retryAfterSeconds =
      typeof rawRetryAfter === 'number' &&
      Number.isFinite(rawRetryAfter) &&
      rawRetryAfter > 0
        ? Math.ceil(rawRetryAfter)
        : undefined;
    const rawLimitType = payload?.limitType;
    const limitType: ChatRateLimitType | undefined =
      rawLimitType === 'per_minute' ||
      rawLimitType === 'per_session' ||
      rawLimitType === 'ip_rate_limit'
        ? rawLimitType
        : undefined;

    return {
      ok: false,
      kind: 'rate_limited',
      preserveDraft: true,
      message: serverError,
      suggestConsultation,
      ...(suggestConsultation
        ? { consultationUrl: sanitizeConsultationUrl(payload?.consultationUrl) }
        : {}),
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      ...(limitType !== undefined ? { limitType } : {}),
    };
  }

  if (status === 400) {
    const serverError =
      payload && typeof payload.error === 'string' && payload.error.trim()
        ? payload.error.trim()
        : 'Nội dung câu hỏi chưa hợp lệ. Vui lòng kiểm tra lại.';
    return {
      ok: false,
      kind: 'validation',
      preserveDraft: true,
      message: serverError,
      suggestConsultation: false,
    };
  }

  if (status === 200 && payload) {
    const reply =
      typeof payload.reply === 'string' ? payload.reply.trim() : '';
    if (reply) {
      const outcome: ChatOutcome = isChatOutcome(payload.outcome)
        ? payload.outcome
        : 'answered';
      const suggestConsultation =
        typeof payload.suggestConsultation === 'boolean'
          ? payload.suggestConsultation
          : outcome !== 'answered';
      const consultationUrl = sanitizeConsultationUrl(payload.consultationUrl);
      const sessionId =
        typeof payload.sessionId === 'string' && isValidUuid(payload.sessionId)
          ? payload.sessionId.trim()
          : fallbackSessionId;

      return {
        ok: true,
        reply,
        outcome,
        suggestConsultation,
        consultationUrl,
        sessionId,
      };
    }
  }

  return {
    ok: false,
    kind: 'service_error',
    preserveDraft: true,
    message:
      'Trợ lý AI tạm thời không trả lời được. Bạn vẫn có thể gửi yêu cầu để nhân viên liên hệ lại.',
    suggestConsultation: true,
    consultationUrl: CHAT_WIDGET_CONSULTATION_PATH,
  };
}

export function classifyChatFetchError(error: unknown): ClassifiedChatFetchError {
  if (
    error &&
    typeof error === 'object' &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  ) {
    return {
      kind: 'timeout',
      preserveDraft: true,
      message:
        'Trợ lý AI phản hồi quá lâu. Nội dung bạn nhập vẫn được giữ lại — hãy thử gửi lại hoặc chuyển sang biểu mẫu tư vấn.',
      suggestConsultation: true,
      consultationUrl: CHAT_WIDGET_CONSULTATION_PATH,
    };
  }

  return {
    kind: 'network',
    preserveDraft: true,
    message:
      'Không thể kết nối máy chủ tư vấn. Nội dung bạn nhập vẫn được giữ lại — vui lòng kiểm tra mạng hoặc gửi yêu cầu tư vấn.',
    suggestConsultation: true,
    consultationUrl: CHAT_WIDGET_CONSULTATION_PATH,
  };
}
