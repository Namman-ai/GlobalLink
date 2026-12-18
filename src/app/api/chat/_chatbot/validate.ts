import { CHATBOT_CONFIG } from '@/app/api/chat/_chatbot/config';
import { isValidUuid } from '@/lib/api/validators';

export interface ValidateMessageResult {
  ok: boolean;
  errorCode?: 'VALIDATION_ERROR' | 'RATE_LIMITED';
  message?: string;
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

/**
 * Kiểm tra độ dài tin nhắn, mã phiên và tần suất theo phiên từ bảng `chat_messages` (mục 4.6.2).
 * TODO: Kết nối đếm tần suất qua `_chatbot/session.ts` khi hoàn thiện CSDL (`GL-48`/`GL-49`).
 */
export async function validateMessage(
  rawMessage: string,
  sessionId?: string | null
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
