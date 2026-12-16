/**
 * Cấu hình mặc định cho mô-đun chatbot tuyển sinh (mục 4.6.2, 4.6.3, 4.6.4).
 */
export const CHATBOT_CONFIG = {
  maxMessageLength: 500,
  maxAnswerLength: 1200,
  maxMessagesPerMinute: 10,
  maxMessagesPerSession: 100,
  geminiTimeoutMs: 10_000,
  temperature: 0.2,
  maxContextRowsPerView: 30,
  recentHistoryTurns: 4,
  sessionTtlDays: 30,
} as const;

export function getCenterContactConfig() {
  return {
    phone: process.env.CENTER_CONTACT_PHONE ?? '',
    email: process.env.CENTER_CONTACT_EMAIL ?? '',
  };
}

export const REGISTRATION_GUIDE_TEXT =
  'Khách có thể gửi yêu cầu tư vấn qua biểu mẫu tư vấn hoặc liên hệ trực tiếp trung tâm để nhân viên tư vấn lập hồ sơ học viên (kèm người giám hộ nếu dưới 18 tuổi) và đăng ký lớp.';
