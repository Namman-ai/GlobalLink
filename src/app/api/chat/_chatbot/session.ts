import type { ChatOutcome } from '@/types/database';

/**
 * Quản lý vòng đời `chat_sessions` (hạn 30 ngày) và `chat_messages` (mục 4.6.2, 4.6.7).
 * Đây là một trong hai nơi duy nhất được phép dùng `createAdminClient()` (`SUPABASE_SERVICE_ROLE_KEY`)
 * và chỉ thao tác trên hai bảng `chat_sessions`, `chat_messages`.
 * TODO: Triển khai tạo/xác thực phiên (`expires_at > now()`), đếm tần suất, đọc lịch sử và `saveTurn`.
 */
export async function saveTurn(params: {
  sessionId: string;
  userContent: string;
  botContent: string;
  outcome: ChatOutcome;
}): Promise<void> {
  void params;
}
