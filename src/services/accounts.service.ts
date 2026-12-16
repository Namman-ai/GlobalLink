/**
 * Dịch vụ quản trị tài khoản nội bộ (UC02, FR03, BR01).
 * Tệp duy nhất trong tầng services được phép dùng `createAdminClient()`
 * (sau khi đã xác nhận vai trò Admin ở Route Handler) để tạo tài khoản
 * và đồng bộ khóa/mở khóa (`ban_duration`) qua Supabase Auth Admin API.
 */
export const ACCOUNTS_SERVICE_STATUS = 'scaffold' as const;
