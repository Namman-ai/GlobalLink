import { apiError } from '@/lib/api/response';
import type { ErrorCode } from '@/types/api';

export interface ErrorCatalogEntry {
  status: number;
  message: string;
}

export const ERROR_CATALOG: Record<ErrorCode, ErrorCatalogEntry> = {
  UNAUTHORIZED: {
    status: 401,
    message: 'Vui lòng đăng nhập để tiếp tục',
  },
  FORBIDDEN: {
    status: 403,
    message: 'Bạn không có quyền thực hiện thao tác này',
  },
  NOT_FOUND: {
    status: 404,
    message: 'Không tìm thấy dữ liệu được yêu cầu',
  },
  VALIDATION_ERROR: {
    status: 400,
    message: 'Dữ liệu đầu vào không hợp lệ',
  },
  INVALID_DISCOUNT: {
    status: 400,
    message: 'Mức giảm phải từ 0 đến 50%',
  },
  GUARDIAN_REQUIRED: {
    status: 409,
    message: 'Học viên dưới 18 tuổi cần có người giám hộ trước khi đăng ký',
  },
  LAST_GUARDIAN_REQUIRED: {
    status: 409,
    message:
      'Không thể ngừng kích hoạt người giám hộ duy nhất của học viên dưới 18 tuổi đã đăng ký lớp',
  },
  CLASS_NOT_ENROLLING: {
    status: 409,
    message: 'Lớp hiện không nhận đăng ký',
  },
  DUPLICATE_ENROLLMENT: {
    status: 409,
    message: 'Học viên đã đăng ký lớp này',
  },
  CLASS_FULL: {
    status: 409,
    message: 'Lớp đã hết chỗ',
  },
  INVALID_AMOUNT: {
    status: 400,
    message: 'Số tiền phải lớn hơn 0',
  },
  AMOUNT_EXCEEDS_BALANCE: {
    status: 409,
    message: 'Số tiền vượt số còn nợ',
  },
  TEACHER_REQUIRED: {
    status: 409,
    message: 'Cần gán giáo viên trước khi mở tuyển sinh',
  },
  INVALID_STATUS_TRANSITION: {
    status: 409,
    message: 'Không thể chuyển sang trạng thái này',
  },
  CLASS_HAS_ENROLLMENTS: {
    status: 409,
    message: 'Không thể hủy lớp đang tuyển sinh đã có học viên đăng ký',
  },
  MAX_STUDENTS_BELOW_ENROLLED: {
    status: 409,
    message: 'Sĩ số tối đa không thể nhỏ hơn số học viên đã đăng ký',
  },
  RATE_LIMITED: {
    status: 429,
    message: 'Bạn gửi quá nhanh, vui lòng thử lại sau',
  },
  CONFLICT: {
    status: 409,
    message: 'Dữ liệu đã tồn tại hoặc xung đột với bản ghi hiện có',
  },
  INTERNAL_ERROR: {
    status: 500,
    message: 'Hệ thống đang gặp sự cố, dữ liệu chưa bị thay đổi',
  },
  NOT_IMPLEMENTED: {
    status: 501,
    message: 'Chức năng đang ở chế độ khung mẫu',
  },
};

export function mapErrorToResponse(
  code: ErrorCode,
  overrideMessage?: string,
  field?: string
) {
  const entry = ERROR_CATALOG[code] ?? ERROR_CATALOG.INTERNAL_ERROR;
  return apiError(code, overrideMessage ?? entry.message, entry.status, field);
}
