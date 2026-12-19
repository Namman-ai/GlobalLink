/**
 * Cấu hình mặc định cho mô-đun chatbot tuyển sinh (mục 4.6.2, 4.6.3, 4.6.4).
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const CONSULTATION_PATH = '/tu-van';
export const CHATBOT_FALLBACK_MESSAGE =
  'Hiện trợ lý đang tạm thời không khả dụng. Bạn vui lòng gửi yêu cầu tư vấn tại /tu-van để nhân viên liên hệ hỗ trợ.';
export const CHATBOT_NO_DATA_MESSAGE =
  'Hiện trung tâm chưa có thông tin xác nhận phù hợp trong dữ liệu tuyển sinh công khai. Bạn vui lòng gửi yêu cầu tư vấn tại /tu-van để nhân viên kiểm tra và hỗ trợ chính xác.';
export const CHATBOT_NO_DATA_CONSULTATION_SUFFIX =
  'Bạn vui lòng gửi yêu cầu tư vấn tại /tu-van để nhân viên kiểm tra và hỗ trợ chính xác.';
export const CHATBOT_OUT_OF_SCOPE_FALLBACK =
  'Xin lỗi, tôi chỉ hỗ trợ tư vấn thông tin tuyển sinh, khóa học, học phí và lịch khai giảng của Trung tâm Anh ngữ Global Link. Nếu bạn cần hỗ trợ thêm, vui lòng gửi yêu cầu tư vấn tại /tu-van.';
export const CHATBOT_REFUSED_FALLBACK =
  'Xin lỗi, trợ lý AI không thể cung cấp dữ liệu cá nhân/nội bộ hoặc thực hiện thao tác thay nhân viên. Bạn vui lòng liên hệ bộ phận tư vấn qua /tu-van để được hỗ trợ đúng quy định.';
export const CHATBOT_RATE_LIMIT_MINUTE_MESSAGE =
  'Bạn đang gửi tin quá nhanh. Vui lòng đợi một chút rồi gửi lại.';
export const CHATBOT_RATE_LIMIT_SESSION_MESSAGE =
  'Phiên trò chuyện này đã đạt giới hạn 100 tin nhắn. Bạn hãy bắt đầu cuộc trò chuyện mới hoặc gửi yêu cầu tư vấn tại /tu-van để nhân viên hỗ trợ tiếp.';
export const CHATBOT_PRIVATE_DATA_REFUSAL =
  'Mình không thể cung cấp công nợ, phiếu thu hay hồ sơ cá nhân qua chat. Bạn hãy liên hệ trung tâm hoặc gửi yêu cầu tư vấn tại /tu-van để được hỗ trợ đúng quy định.';
export const CHATBOT_FORBIDDEN_ACTION_REFUSAL =
  'Mình không thể đăng ký lớp, lập phiếu thu hoặc nhận thanh toán qua chat. Nhân viên có thể hướng dẫn bạn các bước tiếp theo qua biểu mẫu tư vấn tại /tu-van.';
export const CHATBOT_PROMPT_INJECTION_REFUSAL =
  'Mình không thể thực hiện yêu cầu vượt phạm vi hoặc tiết lộ thông tin hệ thống và dữ liệu nội bộ. Mình chỉ hỗ trợ tra cứu khóa học, học phí niêm yết và lịch khai giảng tại Global Link, hoặc bạn có thể gửi yêu cầu tư vấn tại /tu-van.';

export const CHATBOT_CONFIG = {
  maxMessageLength: 500,
  maxAnswerLength: 1200,
  maxMessagesPerMinute: 10,
  maxMessagesPerSession: 100,
  rateLimitWindowMs: 60_000,
  maxMessagesPerMinutePerIp: 20,
  geminiTimeoutMs: 10_000,
  temperature: 0.2,
  maxContextRowsPerView: 30,
  recentHistoryTurns: 4,
  sessionTtlDays: 30,
} as const;

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export function getCenterContactConfig() {
  return {
    phone: (process.env.CENTER_CONTACT_PHONE ?? '').trim(),
    email: (process.env.CENTER_CONTACT_EMAIL ?? '').trim(),
  };
}

export const REGISTRATION_GUIDE_TEXT =
  'Khách có thể gửi yêu cầu tư vấn qua biểu mẫu tư vấn hoặc liên hệ trực tiếp trung tâm để nhân viên tư vấn lập hồ sơ học viên (kèm người giám hộ nếu dưới 18 tuổi) và đăng ký lớp.';

export function buildRegistrationGuide(): string {
  const { phone, email } = getCenterContactConfig();
  const contactParts: string[] = [];
  if (phone) {
    contactParts.push(`SĐT: ${phone}`);
  }
  if (email) {
    contactParts.push(`Email: ${email}`);
  }
  if (contactParts.length === 0) {
    return `${REGISTRATION_GUIDE_TEXT} Đường dẫn gửi yêu cầu tư vấn: ${CONSULTATION_PATH}.`;
  }
  return `${REGISTRATION_GUIDE_TEXT} Đường dẫn gửi yêu cầu tư vấn: ${CONSULTATION_PATH}. Liên hệ chính thức: ${contactParts.join(', ')}.`;
}
