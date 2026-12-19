import type { BadgeVariant } from '@/components/ui';
import type { PaymentMethod } from '@/types/database';

export interface ApiClientError {
  code?: string;
  message: string;
  field?: string;
  status: number;
}

export async function readApiResponse<T>(response: Response): Promise<
  | { ok: true; data: T; status: number }
  | { ok: false; error: ApiClientError }
> {
  const status = response.status;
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
          status,
        },
      };
    }

    if (json.data === undefined) {
      return {
        ok: false,
        error: {
          message: 'Phản hồi từ máy chủ không hợp lệ.',
          status,
        },
      };
    }

    return { ok: true, data: json.data, status };
  } catch {
    return {
      ok: false,
      error: {
        message: 'Không thể kết nối tới máy chủ. Vui lòng thử lại.',
        status,
      },
    };
  }
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  bank_transfer: 'Chuyển khoản',
};

export const PAYMENT_METHOD_BADGE_VARIANTS: Record<
  PaymentMethod,
  BadgeVariant
> = {
  cash: 'info',
  bank_transfer: 'success',
};

const VND_FORMATTER = new Intl.NumberFormat('vi-VN');

export function formatVnd(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '0 đ';
  }
  return `${VND_FORMATTER.format(Math.round(amount))} đ`;
}

export function formatAmountDigits(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '0';
  }
  return VND_FORMATTER.format(Math.round(amount));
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
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(parsed);
}

export function formatDateTimeVi(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }

  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(parsed);
}

export function formatTimeVi(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(parsed);
}

export function formatPaymentCode(id: string): string {
  const compact = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return compact ? `PT-${compact}` : id;
}

export function formatEnrollmentCode(id: string): string {
  const compact = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return compact ? `DK-${compact}` : id;
}
