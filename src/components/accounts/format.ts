import type { BadgeVariant } from '@/components/ui';
import { ROLE_LABELS } from '@/lib/auth/permissions';
import type { ApiErrorPayload, ApiErrorResponse, ApiSuccessResponse } from '@/types/api';
import type { UserRole } from '@/types/database';

export type ApiCallResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiErrorPayload; status: number };

export async function readApiResponse<T>(
  response: Response
): Promise<ApiCallResult<T>> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errPayload = (payload as Partial<ApiErrorResponse> | null)?.error;
    return {
      ok: false,
      status: response.status,
      error: {
        code: errPayload?.code ?? 'INTERNAL_ERROR',
        message:
          errPayload?.message ??
          'Không thể thực hiện yêu cầu lúc này. Vui lòng thử lại.',
        field: errPayload?.field,
      },
    };
  }

  const data = (payload as Partial<ApiSuccessResponse<T>> | null)?.data;
  if (data === undefined) {
    return {
      ok: false,
      status: response.status,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Phản hồi từ máy chủ không hợp lệ.',
      },
    };
  }

  return { ok: true, data };
}

export const ROLE_BADGE_VARIANTS: Record<UserRole, BadgeVariant> = {
  admin: 'info',
  academic: 'neutral',
  advisor: 'neutral',
  cashier: 'neutral',
};

export const ROLE_SCOPE_SUMMARIES: Record<UserRole, string> = {
  admin:
    'Quản lý tài khoản, vai trò; chỉ xem danh mục đào tạo và yêu cầu tư vấn.',
  academic:
    'Quản lý chương trình, khóa học, giáo viên và lớp học; chỉ xem học viên và đăng ký.',
  advisor:
    'Quản lý học viên, người giám hộ, đăng ký lớp và xử lý yêu cầu tư vấn; chỉ xem công nợ và đào tạo.',
  cashier:
    'Lập phiếu thu và tra cứu công nợ; chỉ xem thông tin cơ bản học viên và danh sách đăng ký.',
};

const ROLE_KEY_CAPABILITIES: Record<UserRole, string> = {
  admin: 'quyền quản lý tài khoản',
  academic: 'quyền quản lý khóa học, giáo viên và lớp học',
  advisor: 'quyền quản lý học viên, lập đăng ký và xử lý tư vấn',
  cashier: 'quyền lập phiếu thu và tra cứu công nợ',
};

export function describeRoleTransition(
  identifier: string,
  fromRole: UserRole,
  toRole: UserRole
): string {
  if (fromRole === toRole) {
    return `${identifier} đang giữ vai trò ${ROLE_LABELS[fromRole]}.`;
  }
  return `${identifier} sẽ chuyển từ ${ROLE_LABELS[fromRole]} sang ${ROLE_LABELS[toRole]} (mất ${ROLE_KEY_CAPABILITIES[fromRole]} và nhận ${ROLE_KEY_CAPABILITIES[toRole]}).`;
}

export function formatDateTimeVi(
  value: string | null | undefined,
  emptyLabel = '—'
): string {
  if (!value) {
    return emptyLabel;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return emptyLabel;
  }
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

const CLIENT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CLIENT_MIN_PASSWORD_LENGTH = 8;
const CLIENT_MAX_PASSWORD_LENGTH = 128;
const CLIENT_MAX_FULL_NAME_LENGTH = 200;
const CLIENT_MAX_EMAIL_LENGTH = 254;

export interface CreateAccountDraft {
  fullName: string;
  email: string;
  password: string;
}

export function validatePasswordClient(password: string): string | null {
  if (password.length === 0) {
    return 'Vui lòng nhập mật khẩu.';
  }
  if (password.length < CLIENT_MIN_PASSWORD_LENGTH) {
    return `Mật khẩu phải có ít nhất ${CLIENT_MIN_PASSWORD_LENGTH} ký tự.`;
  }
  if (password.length > CLIENT_MAX_PASSWORD_LENGTH) {
    return `Mật khẩu không được vượt quá ${CLIENT_MAX_PASSWORD_LENGTH} ký tự.`;
  }
  return null;
}

export function validateFullNameClient(fullName: string): string | null {
  const trimmed = fullName.trim();
  if (!trimmed) {
    return 'Vui lòng nhập họ và tên nhân viên.';
  }
  if (trimmed.length > CLIENT_MAX_FULL_NAME_LENGTH) {
    return `Họ và tên không được vượt quá ${CLIENT_MAX_FULL_NAME_LENGTH} ký tự.`;
  }
  return null;
}

export function validateCreateAccountClient(
  draft: CreateAccountDraft
): Record<string, string> {
  const errors: Record<string, string> = {};

  const fullNameError = validateFullNameClient(draft.fullName);
  if (fullNameError) {
    errors.full_name = fullNameError;
  }

  const trimmedEmail = draft.email.trim().toLowerCase();
  if (!trimmedEmail) {
    errors.email = 'Vui lòng nhập email tài khoản.';
  } else if (
    trimmedEmail.length > CLIENT_MAX_EMAIL_LENGTH ||
    !CLIENT_EMAIL_REGEX.test(trimmedEmail)
  ) {
    errors.email =
      'Nhập địa chỉ email đầy đủ, ví dụ nhanvien@globallink.edu.vn.';
  }

  const passwordError = validatePasswordClient(draft.password);
  if (passwordError) {
    errors.password = passwordError;
  }

  return errors;
}
