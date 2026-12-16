import type { UserRole } from '@/types/database';

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

/**
 * Lấy thông tin phiên đăng nhập và hồ sơ `profiles` hiện tại từ Supabase Server Client.
 * TODO: Triển khai đọc `auth.getUser()` và truy vấn `profiles` sau khi có migration SQL.
 */
export async function getCurrentSession(): Promise<SessionUser | null> {
  return null;
}

/**
 * Bắt buộc có phiên hợp lệ và `isActive = true`, nếu không trả lỗi 401/403 ở lớp API.
 */
export async function requireSession(): Promise<SessionUser> {
  const session = await getCurrentSession();
  if (!session) {
    throw new Error('UNAUTHORIZED');
  }
  return session;
}

/**
 * Kiểm tra phiên hiện tại có thuộc danh sách vai trò được phép hay không.
 */
export async function requireRole(
  allowedRoles: readonly UserRole[]
): Promise<SessionUser> {
  const session = await requireSession();
  if (!allowedRoles.includes(session.role)) {
    throw new Error('FORBIDDEN');
  }
  return session;
}
