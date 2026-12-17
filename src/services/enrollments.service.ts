/**
 * Dịch vụ đăng ký lớp (UC07, FR08, BR05–BR10, BR13).
 * Kiểm tra điều kiện tại API rồi gọi hàm RPC `create_enrollment` (SECURITY DEFINER + khóa dòng).
 */
export const ENROLLMENTS_SERVICE_STATUS = 'scaffold' as const;
