import type { BadgeVariant } from '@/components/ui';
import type { ConsultationItem } from '@/services/consultations.service';
import type {
  ApiErrorPayload,
  ApiErrorResponse,
  ApiSuccessResponse,
} from '@/types/api';
import type { ConsultStatus } from '@/types/database';

export type ApiCallResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiErrorPayload; status: number };

export interface ConsultationNotice {
  variant?: 'success' | 'info' | 'warning' | 'error';
  title: string;
  message: string;
}

export const CLIENT_MAX_STAFF_NOTE_LENGTH = 2000;

export const CONSULT_STATUS_LABELS: Record<ConsultStatus, string> = {
  new: 'Mới',
  processing: 'Đang xử lý',
  done: 'Đã hoàn thành',
  closed: 'Đã đóng',
};

export const CONSULT_STATUS_BADGE_VARIANTS: Record<ConsultStatus, BadgeVariant> = {
  new: 'info',
  processing: 'warning',
  done: 'success',
  closed: 'neutral',
};

export const CONSULT_STATUS_OPTIONS: readonly {
  value: ConsultStatus;
  label: string;
}[] = [
  { value: 'new', label: 'Mới' },
  { value: 'processing', label: 'Đang xử lý' },
  { value: 'done', label: 'Đã hoàn thành' },
  { value: 'closed', label: 'Đã đóng' },
];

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

export function formatConsultationContactParts(contact: string): {
  phone: string | null;
  email: string | null;
  raw: string;
} {
  const raw = contact.trim();
  if (!raw) {
    return { phone: null, email: null, raw: '' };
  }

  if (raw.includes('|')) {
    const [first, second] = raw.split('|').map((part) => part.trim());
    const phone = first || null;
    const email = second || null;
    return { phone, email, raw };
  }

  if (raw.includes('@')) {
    return { phone: null, email: raw, raw };
  }

  return { phone: raw, email: null, raw };
}

export function validateStaffNoteClient(note: string): string | null {
  if (note.trim().length > CLIENT_MAX_STAFF_NOTE_LENGTH) {
    return `Ghi chú nội bộ tối đa ${CLIENT_MAX_STAFF_NOTE_LENGTH} ký tự.`;
  }
  return null;
}

export function buildSavedNotice(
  updated: Pick<ConsultationItem, 'request_code' | 'full_name' | 'status'>,
  activeStatusFilter: 'all' | ConsultStatus
): {
  title: string;
  message: string;
  leftActiveFilter: boolean;
} {
  const nextStatusLabel = CONSULT_STATUS_LABELS[updated.status];
  const title = `Đã lưu ${updated.request_code} · ${nextStatusLabel}`;

  if (activeStatusFilter !== 'all' && updated.status !== activeStatusFilter) {
    return {
      leftActiveFilter: true,
      title,
      message: `Yêu cầu của ${updated.full_name} không còn trong bộ lọc “${CONSULT_STATUS_LABELS[activeStatusFilter]}”.`,
    };
  }

  return {
    leftActiveFilter: false,
    title,
    message: 'Trạng thái xử lý và ghi chú nội bộ đã được cập nhật.',
  };
}

export function buildPaginationFallbackNotice(
  updated: Pick<ConsultationItem, 'request_code' | 'status'>,
  activeStatusFilter: 'all' | ConsultStatus,
  remainingTotal: number,
  previousPage: number,
  nextPage: number
): {
  title: string;
  message: string;
} {
  const filterLabel =
    activeStatusFilter === 'all'
      ? 'hiện tại'
      : CONSULT_STATUS_LABELS[activeStatusFilter];

  return {
    title: `${updated.request_code} đã chuyển sang ${CONSULT_STATUS_LABELS[updated.status]}`,
    message: `Bộ lọc ${filterLabel} còn ${remainingTotal} yêu cầu. Bạn đã về trang ${nextPage} vì trang ${previousPage} không còn kết quả.`,
  };
}

export function getEmptyFilterTitle(
  statusFilter: 'all' | ConsultStatus,
  hasSearch: boolean
): string {
  if (hasSearch) {
    return 'Không tìm thấy yêu cầu phù hợp';
  }
  switch (statusFilter) {
    case 'new':
      return 'Không có yêu cầu mới';
    case 'processing':
      return 'Không có yêu cầu đang xử lý';
    case 'done':
      return 'Không có yêu cầu đã hoàn thành';
    case 'closed':
      return 'Không có yêu cầu đã đóng';
    default:
      return 'Không tìm thấy yêu cầu phù hợp';
  }
}
