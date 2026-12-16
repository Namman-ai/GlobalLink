/**
 * Dịch vụ quản lý lớp học, sĩ số (`class_seats`) và chuyển trạng thái (UC05, FR06, BR04–BR06).
 * Sử dụng Supabase Server Client mang phiên người dùng; trigger `enforce_class_status` kiểm tra ở tầng DB.
 */
export const CLASSES_SERVICE_STATUS = 'scaffold' as const;
