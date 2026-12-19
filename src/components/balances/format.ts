import type { BadgeVariant } from '@/components/ui';
import type {
  BalanceEnrollmentItem,
  BalancePaymentStatus,
  StudentBalanceSummary,
} from '@/services/balances.service';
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

export const BALANCE_STATUS_LABELS: Record<BalancePaymentStatus, string> = {
  unpaid: 'Chưa thu',
  partial: 'Thu một phần',
  paid: 'Đã thu đủ',
};

export const BALANCE_STATUS_BADGE_VARIANTS: Record<
  BalancePaymentStatus,
  BadgeVariant
> = {
  unpaid: 'warning',
  partial: 'info',
  paid: 'success',
};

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

export function formatVndDigits(amount: number): string {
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

export function formatEnrollmentCode(id: string): string {
  const compact = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return compact ? `DK-${compact}` : id;
}

export function formatPaymentCode(id: string): string {
  const compact = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return compact ? `PT-${compact}` : id;
}

const FORMULA_INJECTION_PREFIX = /^[=+\-@\t\r]/;

/**
 * Chuẩn hóa một ô CSV theo RFC 4180 đồng thời chống CSV formula injection (`=`, `+`, `-`, `@`).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  const text = String(value);
  const safeText = FORMULA_INJECTION_PREFIX.test(text) ? `'${text}` : text;
  if (/[",\r\n]/.test(safeText)) {
    return `"${safeText.replace(/"/g, '""')}"`;
  }
  return safeText;
}

const UTF8_BOM = '\uFEFF';

export function buildStudentSummaryCsv(
  rows: readonly StudentBalanceSummary[]
): string {
  const header = [
    'Mã học viên',
    'Họ và tên',
    'Số điện thoại',
    'Số đăng ký',
    'Giá gốc (VND)',
    'Giảm giá (VND)',
    'Phải thu (VND)',
    'Đã thu (VND)',
    'Còn nợ (VND)',
    'Trạng thái',
  ];

  const lines = [header.map(escapeCsvCell).join(',')];

  for (const row of rows) {
    lines.push(
      [
        row.student_code,
        row.student_name,
        row.student_phone ?? '',
        row.enrollment_count,
        row.total_applied_fee,
        row.total_discount_amount,
        row.total_amount_due,
        row.total_paid,
        row.total_balance,
        BALANCE_STATUS_LABELS[row.payment_status],
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return `${UTF8_BOM}${lines.join('\r\n')}`;
}

export function buildEnrollmentBalancesCsv(
  rows: readonly BalanceEnrollmentItem[]
): string {
  const header = [
    'Mã đăng ký',
    'Mã học viên',
    'Họ và tên',
    'Số điện thoại',
    'Mã lớp',
    'Khóa học',
    'Giá gốc (VND)',
    'Mức giảm (%)',
    'Tiền giảm (VND)',
    'Phải thu (VND)',
    'Đã thu (VND)',
    'Còn nợ (VND)',
    'Trạng thái',
    'Ngày đăng ký',
  ];

  const lines = [header.map(escapeCsvCell).join(',')];

  for (const row of rows) {
    lines.push(
      [
        formatEnrollmentCode(row.enrollment_id),
        row.student_code,
        row.student_name,
        row.student_phone ?? '',
        row.class_code,
        row.course_name,
        row.applied_fee,
        row.discount_percent,
        row.discount_amount,
        row.amount_due,
        row.total_paid,
        row.balance,
        BALANCE_STATUS_LABELS[row.payment_status],
        formatDateVi(row.created_at),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return `${UTF8_BOM}${lines.join('\r\n')}`;
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
