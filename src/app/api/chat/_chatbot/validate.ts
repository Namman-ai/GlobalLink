import {
  CHATBOT_CONFIG,
  CHATBOT_RATE_LIMIT_MINUTE_MESSAGE,
  CHATBOT_RATE_LIMIT_SESSION_MESSAGE,
} from '@/app/api/chat/_chatbot/config';
import type { SessionRateMetrics } from '@/app/api/chat/_chatbot/session';
import { isValidUuid } from '@/lib/api/validators';

export type ChatRateLimitType = 'per_minute' | 'per_session' | 'ip_rate_limit';

export interface ChatRateLimitResult {
  allowed: boolean;
  limitType?: ChatRateLimitType;
  message?: string;
  retryAfterSeconds?: number;
  suggestConsultation?: boolean;
  source?: 'database' | 'memory' | 'ip_memory';
}

export interface CheckChatRateLimitOptions {
  sessionId?: string | null;
  clientIp?: string | null;
  countSessionMessages?: (
    sessionId: string,
    options?: { windowMs?: number }
  ) => Promise<SessionRateMetrics>;
  now?: Date;
  maxMessagesPerMinute?: number;
  maxMessagesPerSession?: number;
  maxMessagesPerMinutePerIp?: number;
  windowMs?: number;
  recordOnAllow?: boolean;
}

export interface ValidateMessageOptions {
  clientIp?: string | null;
  countSessionMessages?: CheckChatRateLimitOptions['countSessionMessages'];
  now?: Date;
  checkRateLimit?: boolean;
  maxMessagesPerMinute?: number;
  maxMessagesPerSession?: number;
  maxMessagesPerMinutePerIp?: number;
  windowMs?: number;
}

export interface ValidateMessageResult {
  ok: boolean;
  errorCode?: 'VALIDATION_ERROR' | 'RATE_LIMITED';
  message?: string;
  retryAfterSeconds?: number;
  limitType?: ChatRateLimitType;
  suggestConsultation?: boolean;
}

export interface ChatHistoryEntry {
  sender: 'user' | 'bot';
  content: string;
}

export interface ParsedChatRequest {
  message: string;
  sessionId: string | null;
  recentHistory: ChatHistoryEntry[];
}

export type ParseChatRequestResult =
  | { ok: true; data: ParsedChatRequest }
  | { ok: false; errorCode: 'VALIDATION_ERROR'; message: string };

const MAX_RATE_STORE_ENTRIES = 2_000;
const sessionRateStore = new Map<string, number[]>();
const ipRateStore = new Map<string, number[]>();

/**
 * Đặt lại bộ đếm tần suất bộ nhớ tạm (chỉ dùng trong kiểm thử đơn vị).
 */
export function resetChatRateLimitStoreForTest(): void {
  sessionRateStore.clear();
  ipRateStore.clear();
}

function pruneTimestamps(
  store: Map<string, number[]>,
  key: string,
  nowMs: number,
  windowMs: number
): number[] {
  const cutoff = nowMs - windowMs;
  const existing = store.get(key);
  if (!existing || existing.length === 0) {
    return [];
  }
  const active = existing.filter((ts) => ts > cutoff);
  if (active.length === 0) {
    store.delete(key);
  } else if (active.length !== existing.length) {
    store.set(key, active);
  }
  return active;
}

function cleanupStoreIfNeeded(
  store: Map<string, number[]>,
  nowMs: number,
  windowMs: number
): void {
  if (store.size <= MAX_RATE_STORE_ENTRIES) {
    return;
  }
  const cutoff = nowMs - windowMs;
  for (const [key, timestamps] of store.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      store.delete(key);
    } else {
      store.set(key, active);
    }
  }
}

function recordTimestamp(
  store: Map<string, number[]>,
  key: string,
  nowMs: number,
  windowMs: number
): void {
  cleanupStoreIfNeeded(store, nowMs, windowMs);
  const active = pruneTimestamps(store, key, nowMs, windowMs);
  active.push(nowMs);
  store.set(key, active);
}

function computeRetryAfterSeconds(
  timestamps: number[],
  nowMs: number,
  windowMs: number
): number {
  if (timestamps.length === 0) {
    return Math.max(1, Math.ceil(windowMs / 1000));
  }
  const oldest = timestamps[0]!;
  const remainingMs = Math.max(1_000, windowMs - (nowMs - oldest));
  return Math.max(1, Math.ceil(remainingMs / 1000));
}

function logSafeRateLimitFallback(error: unknown): void {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? 'UNKNOWN')
      : 'UNKNOWN';
  console.warn(
    'Không thể đếm tần suất chatbot từ DB, hạ cấp sang bộ nhớ tạm (GL-48):',
    { name, code }
  );
}

/**
 * Lấy địa chỉ IP khách từ header proxy nếu có; trả về `null` nếu không có header
 * để tránh gom chung các yêu cầu test nội bộ không gắn header IP.
 */
export function extractChatClientIp(headers: Headers): string | null {
  const forwardedFor = headers.get('x-forwarded-for');
  if (forwardedFor) {
    const first = forwardedFor.split(',')[0]?.trim();
    if (first) {
      return first;
    }
  }

  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }

  const cfIp = headers.get('cf-connecting-ip')?.trim();
  if (cfIp) {
    return cfIp;
  }

  return null;
}

/**
 * Kiểm tra giới hạn tần suất theo IP (chống xoay sessionId) và theo phiên (`chat_messages` qua
 * `countSessionMessages` kết hợp cửa sổ trượt in-memory chống burst đồng thời — UC10 A6, GL-48).
 */
export async function checkChatRateLimit(
  options: CheckChatRateLimitOptions
): Promise<ChatRateLimitResult> {
  const nowMs = (options.now ?? new Date()).getTime();
  const windowMs = options.windowMs ?? CHATBOT_CONFIG.rateLimitWindowMs;
  const maxMessagesPerMinute =
    options.maxMessagesPerMinute ?? CHATBOT_CONFIG.maxMessagesPerMinute;
  const maxMessagesPerSession =
    options.maxMessagesPerSession ?? CHATBOT_CONFIG.maxMessagesPerSession;
  const maxMessagesPerMinutePerIp =
    options.maxMessagesPerMinutePerIp ?? CHATBOT_CONFIG.maxMessagesPerMinutePerIp;
  const recordOnAllow = options.recordOnAllow !== false;

  const clientIp =
    typeof options.clientIp === 'string' && options.clientIp.trim()
      ? options.clientIp.trim()
      : null;

  // 1. Chặn đổi sessionId liên tục bằng giới hạn theo IP (nếu có header IP)
  if (clientIp) {
    const ipTimestamps = pruneTimestamps(ipRateStore, clientIp, nowMs, windowMs);
    if (ipTimestamps.length >= maxMessagesPerMinutePerIp) {
      return {
        allowed: false,
        limitType: 'ip_rate_limit',
        message: CHATBOT_RATE_LIMIT_MINUTE_MESSAGE,
        retryAfterSeconds: computeRetryAfterSeconds(
          ipTimestamps,
          nowMs,
          windowMs
        ),
        suggestConsultation: false,
        source: 'ip_memory',
      };
    }
  }

  // 2. Giới hạn theo phiên: tổng tin nhắn/phiên (100) và tốc độ/phút (10)
  const normalizedSessionId =
    typeof options.sessionId === 'string' && isValidUuid(options.sessionId)
      ? options.sessionId.trim()
      : null;

  let source: ChatRateLimitResult['source'] = clientIp ? 'ip_memory' : 'memory';

  if (normalizedSessionId) {
    const sessionTimestamps = pruneTimestamps(
      sessionRateStore,
      normalizedSessionId,
      nowMs,
      windowMs
    );
    const memCount = sessionTimestamps.length;

    if (options.countSessionMessages) {
      let dbChecked = false;
      try {
        const metrics = await options.countSessionMessages(normalizedSessionId, {
          windowMs,
        });
        dbChecked = true;
        source = 'database';

        if (metrics.totalUserMessages >= maxMessagesPerSession) {
          return {
            allowed: false,
            limitType: 'per_session',
            message: CHATBOT_RATE_LIMIT_SESSION_MESSAGE,
            suggestConsultation: true,
            source: 'database',
          };
        }

        if (metrics.messagesInLastMinute >= maxMessagesPerMinute) {
          return {
            allowed: false,
            limitType: 'per_minute',
            message: CHATBOT_RATE_LIMIT_MINUTE_MESSAGE,
            retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
            suggestConsultation: false,
            source: 'database',
          };
        }
      } catch (error) {
        logSafeRateLimitFallback(error);
      }

      if (memCount >= maxMessagesPerMinute) {
        return {
          allowed: false,
          limitType: 'per_minute',
          message: CHATBOT_RATE_LIMIT_MINUTE_MESSAGE,
          retryAfterSeconds: computeRetryAfterSeconds(
            sessionTimestamps,
            nowMs,
            windowMs
          ),
          suggestConsultation: false,
          source: 'memory',
        };
      }

      if (!dbChecked) {
        source = 'memory';
      }
    } else {
      source = 'memory';
      if (memCount >= maxMessagesPerMinute) {
        return {
          allowed: false,
          limitType: 'per_minute',
          message: CHATBOT_RATE_LIMIT_MINUTE_MESSAGE,
          retryAfterSeconds: computeRetryAfterSeconds(
            sessionTimestamps,
            nowMs,
            windowMs
          ),
          suggestConsultation: false,
          source: 'memory',
        };
      }
    }
  }

  if (recordOnAllow) {
    if (clientIp) {
      recordTimestamp(ipRateStore, clientIp, nowMs, windowMs);
    }
    if (normalizedSessionId) {
      recordTimestamp(sessionRateStore, normalizedSessionId, nowMs, windowMs);
    }
  }

  return { allowed: true, source };
}

/**
 * Kiểm tra độ dài tin nhắn, mã phiên và (khi truyền tùy chọn) tần suất theo phiên/IP
 * qua hàm `countSessionMessages` của `_chatbot/session.ts` (mục 4.6.2, UC10 A6, GL-48).
 */
export async function validateMessage(
  rawMessage: string,
  sessionId?: string | null,
  options?: ValidateMessageOptions
): Promise<ValidateMessageResult> {
  if (typeof rawMessage !== 'string') {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      message: 'Vui lòng nhập nội dung câu hỏi.',
    };
  }

  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      message: 'Vui lòng nhập nội dung câu hỏi.',
    };
  }

  if (trimmed.length > CHATBOT_CONFIG.maxMessageLength) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      message: `Nội dung câu hỏi không được vượt quá ${CHATBOT_CONFIG.maxMessageLength} ký tự.`,
    };
  }

  if (sessionId !== undefined && sessionId !== null && sessionId !== '') {
    if (!isValidUuid(sessionId)) {
      return {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        message: 'Mã phiên trò chuyện không hợp lệ.',
      };
    }
  }

  if (
    options &&
    (options.checkRateLimit === true ||
      options.countSessionMessages !== undefined ||
      options.clientIp !== undefined)
  ) {
    const rateResult = await checkChatRateLimit({
      sessionId,
      clientIp: options.clientIp,
      countSessionMessages: options.countSessionMessages,
      now: options.now,
      maxMessagesPerMinute: options.maxMessagesPerMinute,
      maxMessagesPerSession: options.maxMessagesPerSession,
      maxMessagesPerMinutePerIp: options.maxMessagesPerMinutePerIp,
      windowMs: options.windowMs,
    });

    if (!rateResult.allowed) {
      return {
        ok: false,
        errorCode: 'RATE_LIMITED',
        message: rateResult.message ?? CHATBOT_RATE_LIMIT_MINUTE_MESSAGE,
        retryAfterSeconds: rateResult.retryAfterSeconds,
        limitType: rateResult.limitType,
        suggestConsultation: rateResult.suggestConsultation,
      };
    }
  }

  return { ok: true };
}

function normalizeRecentHistory(rawHistory: unknown): ChatHistoryEntry[] {
  if (!Array.isArray(rawHistory)) {
    return [];
  }

  const normalized: ChatHistoryEntry[] = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const candidate = item as { sender?: unknown; content?: unknown };
    if (candidate.sender !== 'user' && candidate.sender !== 'bot') {
      continue;
    }
    if (typeof candidate.content !== 'string') {
      continue;
    }
    const content = candidate.content.trim();
    if (!content) {
      continue;
    }
    normalized.push({
      sender: candidate.sender,
      content:
        content.length > CHATBOT_CONFIG.maxAnswerLength
          ? content.slice(0, CHATBOT_CONFIG.maxAnswerLength)
          : content,
    });
  }

  const maxEntries = CHATBOT_CONFIG.recentHistoryTurns * 2;
  return normalized.length > maxEntries
    ? normalized.slice(-maxEntries)
    : normalized;
}

export async function parseChatRequestBody(
  raw: unknown
): Promise<ParseChatRequestResult> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      message: 'Dữ liệu gửi lên không hợp lệ.',
    };
  }

  const body = raw as {
    message?: unknown;
    sessionId?: unknown;
    recentHistory?: unknown;
  };

  if (typeof body.message !== 'string') {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      message: 'Vui lòng nhập nội dung câu hỏi.',
    };
  }

  let normalizedSessionId: string | null = null;
  if (body.sessionId !== undefined && body.sessionId !== null) {
    if (typeof body.sessionId !== 'string') {
      return {
        ok: false,
        errorCode: 'VALIDATION_ERROR',
        message: 'Mã phiên trò chuyện không hợp lệ.',
      };
    }
    const trimmedSessionId = body.sessionId.trim();
    normalizedSessionId = trimmedSessionId ? trimmedSessionId : null;
  }

  const validation = await validateMessage(body.message, normalizedSessionId);
  if (!validation.ok) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      message: validation.message ?? 'Dữ liệu gửi lên không hợp lệ.',
    };
  }

  return {
    ok: true,
    data: {
      message: body.message.trim(),
      sessionId: normalizedSessionId,
      recentHistory: normalizeRecentHistory(body.recentHistory),
    },
  };
}
