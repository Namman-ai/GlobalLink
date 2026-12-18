const VND_FORMATTER = new Intl.NumberFormat('vi-VN');

export function formatVnd(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '0 đ';
  }
  return `${VND_FORMATTER.format(Math.round(amount))} đ`;
}

export function formatIntegerDots(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '';
  }
  return VND_FORMATTER.format(Math.round(amount));
}

export function formatDurationWeeks(weeks: number): string {
  return `${weeks} tuần`;
}

/**
 * Chuẩn hóa chuỗi nhập số nguyên (cho phép nhập kèm dấu chấm/khoảng trắng phân cách nghìn hoặc dấu trừ).
 */
export function parseIntegerInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/[.\s,]/g, '');
  if (!cleaned || !/^-?\d+$/.test(cleaned)) {
    return null;
  }
  const parsed = Number(cleaned);
  if (!Number.isSafeInteger(parsed)) {
    return null;
  }
  return parsed;
}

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
