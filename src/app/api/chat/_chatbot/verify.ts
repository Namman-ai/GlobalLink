import {
  CHATBOT_CONFIG,
  CHATBOT_FALLBACK_MESSAGE,
} from '@/app/api/chat/_chatbot/config';
import type { PublicChatContext } from '@/app/api/chat/_chatbot/context';
import type { GeminiRawResponse } from '@/app/api/chat/_chatbot/gemini';
import type { ChatOutcome } from '@/types/database';

export interface VerifiedChatResult {
  outcome: ChatOutcome;
  answer: string;
  suggestConsultation: boolean;
}

/**
 * Kiểm tra đầu ra từ Gemini (mục 4.6.5):
 * - JSON hợp lệ, độ dài <= 1200 ký tự
 * - Khi `raw` rỗng hoặc null -> fallback_error + gợi ý gửi yêu cầu tư vấn
 * - TODO (`GL-47` / `S16`): Khi `status = "answered"`, chuẩn hóa số tiền về đồng nguyên,
 *   ngày về YYYY-MM-DD để đối chiếu `<du_lieu>` và chặn SĐT/email ngoài thông tin chính thức.
 */
export function verifyAnswer(
  raw: GeminiRawResponse | null,
  context: PublicChatContext
): VerifiedChatResult {
  void context;
  if (!raw) {
    return {
      outcome: 'fallback_error',
      answer: CHATBOT_FALLBACK_MESSAGE,
      suggestConsultation: true,
    };
  }

  const trimmed = raw.answer.trim();
  if (!trimmed) {
    return {
      outcome: 'fallback_error',
      answer: CHATBOT_FALLBACK_MESSAGE,
      suggestConsultation: true,
    };
  }

  const boundedAnswer =
    trimmed.length > CHATBOT_CONFIG.maxAnswerLength
      ? `${trimmed.slice(0, CHATBOT_CONFIG.maxAnswerLength - 3).trimEnd()}...`
      : trimmed;

  return {
    outcome: raw.status,
    answer: boundedAnswer,
    suggestConsultation: raw.status !== 'answered',
  };
}
