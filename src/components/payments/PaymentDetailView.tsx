'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Printer,
  Receipt,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  LoadingState,
} from '@/components/ui';
import type { PaymentDetail } from '@/services/payments.service';
import {
  formatDateTimeVi,
  formatEnrollmentCode,
  formatPaymentCode,
  formatVnd,
  PAYMENT_METHOD_BADGE_VARIANTS,
  PAYMENT_METHOD_LABELS,
} from './format';

export interface PaymentDetailViewProps {
  detail: PaymentDetail | null;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onRetry: () => void;
  backLabel?: string;
}

export function PaymentDetailView({
  detail,
  loading,
  error,
  onBack,
  onRetry,
  backLabel = 'Về sổ phiếu thu',
}: PaymentDetailViewProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyId() {
    if (!detail) {
      return;
    }
    try {
      await navigator.clipboard.writeText(detail.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)] print:hidden"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{backLabel}</span>
      </button>

      {loading && <LoadingState label="Đang tải chi tiết phiếu thu..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải chi tiết phiếu thu"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && detail && (
        <div className="glass-content space-y-6 rounded-3xl p-6 sm:p-7 print:border-slate-300 print:shadow-none">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{formatPaymentCode(detail.id)}</Badge>
                <Badge variant={PAYMENT_METHOD_BADGE_VARIANTS[detail.method]}>
                  {PAYMENT_METHOD_LABELS[detail.method]}
                </Badge>
                <Badge variant="neutral">Không sửa/xóa (BR12)</Badge>
              </div>
              <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
                Chi tiết phiếu thu
              </h2>
              <p className="text-sm tabular-nums text-[var(--muted-foreground)]">
                {formatPaymentCode(detail.id)} · Thu lúc{' '}
                {formatDateTimeVi(detail.paid_at)}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyId()}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary)] underline-offset-4 hover:text-[var(--primary-hover)] hover:underline print:hidden"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-[var(--success)]" />
                    <span className="text-[var(--success)]">
                      Đã sao chép mã phiếu thu
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Sao chép mã phiếu (UUID)</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
              <Button
                variant="secondary"
                onClick={() => window.print()}
                aria-label="In phiếu thu"
              >
                <Printer className="h-4 w-4" />
                <span>In phiếu thu</span>
              </Button>
              {detail.enrollment_balance > 0 && (
                <Link
                  href={`/payments/new?enrollment_id=${detail.enrollment_id}&student_id=${detail.student_id}`}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-4 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)]"
                >
                  <Receipt className="h-4 w-4" />
                  <span>Thu tiếp</span>
                </Link>
              )}
            </div>
          </div>

          <div className="space-y-4 border-t border-[var(--border)] pt-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                  Học viên &amp; Lượt đăng ký
                </h3>
                <p className="mt-1 text-base font-bold text-[var(--foreground)]">
                  {detail.student_name || 'Học viên'} ·{' '}
                  <span className="font-mono">{detail.student_code}</span>
                </p>
                <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
                  <span className="whitespace-nowrap font-mono font-semibold text-[var(--foreground)]">
                    {formatEnrollmentCode(detail.enrollment_id)}
                  </span>{' '}
                  · {detail.class_code} · {detail.course_name}
                  {detail.student_phone
                    ? ` · SĐT ${detail.student_phone}`
                    : ''}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3 print:hidden">
                <Link
                  href={`/balances?enrollment_id=${detail.enrollment_id}&student_id=${detail.student_id}`}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--primary)] hover:text-[var(--primary-hover)] hover:underline"
                >
                  <span>Xem công nợ</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={`/enrollments?id=${detail.enrollment_id}`}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--primary)] hover:text-[var(--primary-hover)] hover:underline"
                >
                  <span>Xem đăng ký</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="border-t border-[var(--border)] pt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Thông tin phiếu thu
              </h3>
              <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4 sm:px-5">
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-[var(--muted-foreground)]">Mã phiếu</dt>
                  <dd className="font-mono font-semibold text-[var(--foreground)]">
                    {formatPaymentCode(detail.id)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-[var(--muted-foreground)]">Thời điểm</dt>
                  <dd className="font-semibold tabular-nums text-[var(--foreground)]">
                    {formatDateTimeVi(detail.paid_at)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-[var(--muted-foreground)]">Người lập</dt>
                  <dd className="font-semibold text-[var(--foreground)]">
                    {detail.created_by_name ?? 'Thu ngân'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-[var(--muted-foreground)]">Phương thức</dt>
                  <dd className="font-semibold text-[var(--foreground)]">
                    {PAYMENT_METHOD_LABELS[detail.method]}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3 py-3 text-sm">
                  <dt className="shrink-0 text-[var(--muted-foreground)]">Ghi chú</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-[var(--foreground)]/85">
                    {detail.note ?? 'Không có ghi chú'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3.5 text-sm">
                  <dt className="font-semibold text-[var(--foreground)]">Số tiền thu</dt>
                  <dd className="shrink-0 whitespace-nowrap text-lg font-extrabold tabular-nums text-[var(--primary)]">
                    {formatVnd(detail.amount)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border-t border-[var(--border)] pt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Đối chiếu công nợ lớp này
              </h3>
              <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4 sm:px-5">
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-[var(--muted-foreground)]">Số phải thu</dt>
                  <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
                    {formatVnd(detail.amount_due)}
                  </dd>
                </div>
                {detail.balance_after_payment !== null && (
                  <div className="flex items-center justify-between gap-3 py-3 text-sm">
                    <dt className="font-semibold text-[var(--foreground)]/85">
                      Nợ lớp này sau lần thu
                    </dt>
                    <dd
                      className={`shrink-0 whitespace-nowrap text-base font-extrabold tabular-nums ${
                        detail.balance_after_payment > 0
                          ? 'text-[var(--warning-text)]'
                          : 'text-[var(--success)]'
                      }`}
                    >
                      {formatVnd(detail.balance_after_payment)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-[var(--muted-foreground)]">Còn nợ hiện tại</dt>
                  <dd className="flex flex-wrap items-center justify-end gap-2 font-semibold tabular-nums">
                    <span
                      className={`whitespace-nowrap ${
                        detail.enrollment_balance > 0
                          ? 'text-[var(--warning-text)]'
                          : 'text-[var(--success)]'
                      }`}
                    >
                      {formatVnd(detail.enrollment_balance)}
                    </span>
                    {detail.enrollment_balance <= 0 && (
                      <Badge variant="success">Đã thu đủ</Badge>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="flex justify-end border-t border-[var(--border)] pt-4 print:hidden">
            <Button variant="secondary" onClick={onBack}>
              Quay lại sổ phiếu thu
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
