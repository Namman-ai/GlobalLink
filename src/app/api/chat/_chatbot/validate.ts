import { CHATBOT_CONFIG } from '@/app/api/chat/_chatbot/config';

export interface ValidateMessageResult {
  ok: boolean;
  errorCode?: 'VALIDATION_ERROR' | 'RATE_LIMITED';
  message?: string;
}

/**
 * Kiểm tra độ dài tin nhắn, mã phiên và tần suất theo phiên từ bảng `chat_messages` (mục 4.6.2).
 * TODO: Kết nối đếm tần suất qua `_chatbot/session.ts` khi hoàn thiện CSDL.
 */
export async function validateMessage(
  rawMessage: string,
  sessionId?: string | null
): Promise<ValidateMessageResult> {
  void sessionId;
  const trimmed = rawMessage.trim();
  if (!trimmed || trimmed.length > CHATBOT_CONFIG.maxMessageLength) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      message: `Tin nhắn phải từ 1 đến ${CHATBOT_CONFIG.maxMessageLength} ký tự.`,
    };
  }
  return { ok: true };
}
