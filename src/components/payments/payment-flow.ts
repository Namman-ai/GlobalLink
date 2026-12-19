import type { BadgeVariant } from '@/components/ui';
import {
  isPaymentMethod,
  MAX_PAYMENT_NOTE_LENGTH,
} from '@/services/payments.service';
import type { PaymentMethod } from '@/types/database';
import { formatVnd } from './format';

export type ParseAmountResult =
  | { ok: true; amount: number }
  | {
      ok: false;
      reason: 'empty' | 'not_a_number' | 'non_positive' | 'non_integer';
      error: string;
    };

const MAX_PAYMENT_AMOUNT = 99_999_999_999_999;

/**
 * Phân tích chuỗi số tiền thu (hỗ trợ nhập thuần `700000` hoặc ngăn hàng nghìn `700.000`, `1,500,000`, `2 000 000`).
 * Từ chối chữ cái, ký tự lạ, số <= 0 và số thập phân theo UC08 A1 / Figma M07.
 */
export function parsePaymentAmountInput(raw: string): ParseAmountResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ok: false,
      reason: 'empty',
      error: 'Vui lòng nhập số tiền thu.',
    };
  }

  if (trimmed.startsWith('-')) {
    const rest = trimmed.slice(1).trim();
    if (/^[\d.,\s]+$/.test(rest) && /\d/.test(rest)) {
      return {
        ok: false,
        reason: 'non_positive',
        error: 'Số tiền phải lớn hơn 0.',
      };
    }
    return {
      ok: false,
      reason: 'not_a_number',
      error: 'Số tiền chỉ được chứa chữ số (VNĐ).',
    };
  }

  if (!/^[\d.,\s]+$/.test(trimmed) || !/\d/.test(trimmed)) {
    return {
      ok: false,
      reason: 'not_a_number',
      error: 'Số tiền chỉ được chứa chữ số (VNĐ).',
    };
  }

  const isPlainDigits = /^\d+$/.test(trimmed);
  const isDotGrouped = /^\d{1,3}(\.\d{3})+$/.test(trimmed);
  const isCommaGrouped = /^\d{1,3}(,\d{3})+$/.test(trimmed);
  const isSpaceGrouped = /^\d{1,3}( \d{3})+$/.test(trimmed);

  if (!isPlainDigits && !isDotGrouped && !isCommaGrouped && !isSpaceGrouped) {
    if (/^\d+[.,]\d+$/.test(trimmed)) {
      return {
        ok: false,
        reason: 'non_integer',
        error: 'Số tiền thu phải là số nguyên đồng (không có phần thập phân).',
      };
    }
    return {
      ok: false,
      reason: 'not_a_number',
      error: 'Định dạng số tiền không hợp lệ. Ví dụ: 700000 hoặc 700.000.',
    };
  }

  const digitsOnly = trimmed.replace(/[.,\s]/g, '');
  const amount = Number(digitsOnly);

  if (!Number.isSafeInteger(amount) || amount > MAX_PAYMENT_AMOUNT) {
    return {
      ok: false,
      reason: 'not_a_number',
      error: 'Số tiền vượt quá giới hạn cho phép.',
    };
  }

  if (amount <= 0) {
    return {
      ok: false,
      reason: 'non_positive',
      error: 'Số tiền phải lớn hơn 0.',
    };
  }

  return { ok: true, amount };
}

export type PaymentDraftEvaluation =
  | {
      valid: true;
      amount: number;
      method: PaymentMethod;
      note: string | null;
      projectedBalance: number;
      isFullSettlement: boolean;
    }
  | {
      valid: false;
      reason:
        | 'already_paid'
        | 'empty'
        | 'not_a_number'
        | 'non_positive'
        | 'non_integer'
        | 'exceeds_balance'
        | 'invalid_method'
        | 'note_too_long';
      field?: 'amount' | 'method' | 'note';
      error: string;
    };

/**
 * Kiểm tra nháp phiếu thu trước khi chuyển sang bước xác nhận (BR11, UC08 A1–A3).
 */
export function evaluatePaymentDraft(params: {
  rawAmount: string;
  currentBalance: number;
  method: string;
  note: string;
}): PaymentDraftEvaluation {
  const { rawAmount, currentBalance, method, note } = params;

  if (!Number.isFinite(currentBalance) || currentBalance <= 0) {
    return {
      valid: false,
      reason: 'already_paid',
      field: 'amount',
      error:
        'Đăng ký này đã thu đủ học phí, không thể lập thêm phiếu thu.',
    };
  }

  const parsed = parsePaymentAmountInput(rawAmount);
  if (!parsed.ok) {
    return {
      valid: false,
      reason: parsed.reason,
      field: 'amount',
      error: parsed.error,
    };
  }

  if (parsed.amount > currentBalance) {
    return {
      valid: false,
      reason: 'exceeds_balance',
      field: 'amount',
      error: `Số tiền vượt số còn nợ hiện tại (${formatVnd(currentBalance)}).`,
    };
  }

  if (!isPaymentMethod(method)) {
    return {
      valid: false,
      reason: 'invalid_method',
      field: 'method',
      error: 'Vui lòng chọn phương thức thanh toán hợp lệ.',
    };
  }

  const trimmedNote = note.trim();
  if (trimmedNote.length > MAX_PAYMENT_NOTE_LENGTH) {
    return {
      valid: false,
      reason: 'note_too_long',
      field: 'note',
      error: `Ghi chú không được vượt quá ${MAX_PAYMENT_NOTE_LENGTH} ký tự.`,
    };
  }

  const projectedBalance = Math.max(0, currentBalance - parsed.amount);
  return {
    valid: true,
    amount: parsed.amount,
    method,
    note: trimmedNote.length > 0 ? trimmedNote : null,
    projectedBalance,
    isFullSettlement: projectedBalance === 0,
  };
}

export type PaymentSubmitErrorKind =
  | 'balance_changed_or_exceeded'
  | 'invalid_amount'
  | 'not_found'
  | 'forbidden'
  | 'uncertain_reconcile'
  | 'generic_error';

/**
 * Phân loại lỗi khi gửi `POST /api/payments` (bao gồm lỗi 5xx / mất kết nối cần đối chiếu lại).
 */
export function classifyPaymentSubmitError(error: {
  code?: string;
  status?: number;
  isNetworkOrTimeout?: boolean;
}): PaymentSubmitErrorKind {
  if (
    error.isNetworkOrTimeout ||
    (error.status !== undefined && error.status >= 500)
  ) {
    return 'uncertain_reconcile';
  }

  switch (error.code) {
    case 'AMOUNT_EXCEEDS_BALANCE':
      return 'balance_changed_or_exceeded';
    case 'INVALID_AMOUNT':
      return 'invalid_amount';
    case 'NOT_FOUND':
      return 'not_found';
    case 'FORBIDDEN':
      return 'forbidden';
    default:
      return 'generic_error';
  }
}

export function getEnrollmentPaymentStatus(
  amountDue: number,
  totalPaid: number,
  balance: number
): {
  key: 'paid' | 'partial' | 'unpaid';
  label: string;
  variant: BadgeVariant;
} {
  if (balance <= 0 && amountDue >= 0) {
    return { key: 'paid', label: 'Đã thu đủ', variant: 'success' };
  }
  if (totalPaid > 0) {
    return { key: 'partial', label: 'Thu một phần', variant: 'warning' };
  }
  return { key: 'unpaid', label: 'Chưa thu', variant: 'neutral' };
}
