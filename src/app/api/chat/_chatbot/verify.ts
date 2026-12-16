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
 * - Khi status = "answered": chuẩn hóa số tiền về đồng nguyên và ngày về YYYY-MM-DD để đối chiếu `<du_lieu>`
 * - Chặn SĐT/email lạ ngoài thông tin liên hệ chính thức của trung tâm
 * TODO: Cài đặt logic chuẩn hóa và kiểm tra đầy đủ.
 */
export function verifyAnswer(
  raw: GeminiRawResponse | null,
  context: PublicChatContext
): VerifiedChatResult {
  void context;
  if (!raw) {
    return {
      outcome: 'fallback_error',
      answer:
        'Hiện trợ lý đang tạm thời không khả dụng. Bạn vui lòng gửi yêu cầu tư vấn để nhân viên liên hệ hỗ trợ.',
      suggestConsultation: true,
    };
  }
  return {
    outcome: raw.status,
    answer: raw.answer,
    suggestConsultation: raw.status !== 'answered',
  };
}
