import type { BadgeVariant } from '@/components/ui';
import type { ClassStatus } from '@/types/database';

export interface ApiClientError {
  code?: string;
  message: string;
  field?: string;
}

export async function readApiResponse<T>(response: Response): Promise<
  | { ok: true; data: T }
  | { ok: false; error: ApiClientError }
> {
  try {
    const json = (await response.json()) as {
      data?: T;
      error?: { code?: string; message?: string; field?: string };
    };

    if (!response.ok || json.error) {
      return {
        ok: false,
        error: {
          code: json.error?.code,
          message:
            json.error?.message ?? 'Không thể xử lý yêu cầu. Vui lòng thử lại.',
          field: json.error?.field,
        },
      };
    }

    if (json.data === undefined) {
      return {
        ok: false,
        error: { message: 'Phản hồi từ máy chủ không hợp lệ.' },
      };
    }

    return { ok: true, data: json.data };
  } catch {
    return {
      ok: false,
      error: { message: 'Không thể kết nối tới máy chủ. Vui lòng thử lại.' },
    };
  }
}

export const CLASS_STATUS_LABELS: Record<ClassStatus, string> = {
  preparing: 'Chuẩn bị',
  enrolling: 'Đang tuyển sinh',
  in_progress: 'Đang học',
  completed: 'Đã kết thúc',
  cancelled: 'Đã hủy',
};

export const CLASS_STATUS_BADGE_VARIANTS: Record<ClassStatus, BadgeVariant> = {
  preparing: 'neutral',
  enrolling: 'info',
  in_progress: 'success',
  completed: 'neutral',
  cancelled: 'danger',
};

export const CLASS_STATUS_DESCRIPTIONS: Record<ClassStatus, string> = {
  preparing: 'Lớp đã tạo, chưa mở nhận đăng ký học viên.',
  enrolling: 'Đang nhận đăng ký mới nếu còn chỗ trống.',
  in_progress: 'Lớp đã khai giảng và đang học, không nhận đăng ký mới.',
  completed: 'Lớp đã hoàn thành chương trình.',
  cancelled: 'Lớp không tổ chức.',
};

export const CLASS_TRANSITION_ACTION_LABELS: Record<ClassStatus, string> = {
  preparing: 'Đưa về chuẩn bị',
  enrolling: 'Mở tuyển sinh',
  in_progress: 'Bắt đầu học',
  completed: 'Kết thúc lớp',
  cancelled: 'Hủy lớp',
};

const VND_FORMATTER = new Intl.NumberFormat('vi-VN');

export function formatVnd(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '0 đ';
  }
  return `${VND_FORMATTER.format(Math.round(amount))} đ`;
}

export function formatDateVi(isoDate: string): string {
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (dateOnlyMatch) {
    const [, year, month, day] = dateOnlyMatch;
    return `${day}/${month}/${year}`;
  }

  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }

  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsed);
}
