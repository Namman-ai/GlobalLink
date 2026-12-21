'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  Eye,
  Receipt,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  LoadingState,
} from '@/components/ui';
import type { BalanceEnrollmentDetail } from '@/services/balances.service';
import type { UserRole } from '@/types/database';
import {
  BALANCE_STATUS_BADGE_VARIANTS,
  BALANCE_STATUS_LABELS,
  formatDateTimeVi,
  formatDateVi,
  formatEnrollmentCode,
  formatPaymentCode,
  formatVnd,
  PAYMENT_METHOD_BADGE_VARIANTS,
  PAYMENT_METHOD_LABELS,
} from './format';

export interface BalanceDetailViewProps {
  detail: BalanceEnrollmentDetail | null;
  role: UserRole;
  loading: boolean;
  error: string | null;
  onBackToList: () => void;
  onBackToStudent?: () => void;
  onRetry: () => void;
}

export function BalanceDetailView({
  detail,
  role,
  loading,
  error,
  onBackToList,
  onBackToStudent,
  onRetry,
}: BalanceDetailViewProps) {
  const [copied, setCopied] = useState(false);

  const isCashier = role === 'cashier';
  const isAdvisor = role === 'advisor';

  async function handleCopyId() {
    if (!detail) {
      return;
    }
    try {
      await navigator.clipboard.writeText(detail.enrollment_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        {onBackToStudent ? (
          <button
            type="button"
            onClick={onBackToStudent}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Về công nợ học viên</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Về danh sách công nợ</span>
          </button>
        )}

        {onBackToStudent && (
          <button
            type="button"
            onClick={onBackToList}
            className="text-sm font-medium text-[var(--muted-foreground)] underline-offset-4 transition-colors hover:text-[var(--foreground)] hover:underline"
          >
            Danh sách công nợ
          </button>
        )}
      </div>

      {loading && <LoadingState label="Đang tải chi tiết công nợ..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải chi tiết công nợ"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && detail && (
        <div className="glass-content space-y-6 rounded-3xl p-6 sm:p-7 print:border-slate-300 print:shadow-none">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="neutral">
                  {formatEnrollmentCode(detail.enrollment_id)}
                </Badge>
                <Badge
                  variant={BALANCE_STATUS_BADGE_VARIANTS[detail.payment_status]}
                >
                  {BALANCE_STATUS_LABELS[detail.payment_status]}
                </Badge>
                {isAdvisor && (
                  <Badge variant="info">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3 w-3" />
                      Chỉ xem · Tư vấn
                    </span>
                  </Badge>
                )}
              </div>

              <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
                Chi tiết công nợ
              </h2>

              <p className="text-base font-semibold text-[var(--foreground)]">
                {detail.student_name} ·{' '}
                <span className="font-mono text-sm font-semibold text-[var(--muted-foreground)]">
                  {detail.student_code}
                </span>
                {detail.student_phone && (
                  <span className="font-mono text-sm font-normal text-[var(--muted-foreground)]">
                    {' '}
                    · {detail.student_phone}
                  </span>
                )}
              </p>

              <p className="text-sm text-[var(--muted-foreground)]">
                <Link
                  href={`/enrollments?id=${detail.enrollment_id}`}
                  className="inline-flex items-center gap-0.5 font-mono font-semibold text-[var(--primary)] underline underline-offset-4 hover:text-[var(--primary-hover)]"
                >
                  <span>{formatEnrollmentCode(detail.enrollment_id)}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>{' '}
                · {detail.class_code} · {detail.course_name} · Đăng ký{' '}
                {formatDateVi(detail.created_at)}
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
                      Đã sao chép mã đăng ký (UUID)
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Sao chép mã đăng ký (UUID)</span>
                  </>
                )}
              </button>
            </div>

            {isCashier && detail.balance > 0 && (
              <div className="shrink-0 print:hidden">
                <Link
                  href={`/payments/new?enrollment_id=${detail.enrollment_id}&student_id=${detail.student_id}`}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-5 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-colors hover:bg-[var(--primary-hover)]"
                >
                  <Receipt className="h-4 w-4" />
                  <span>Lập phiếu thu</span>
                </Link>
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border)] pt-5">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Đối chiếu học phí và công nợ
            </h3>
            <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4">
              <div className="flex items-center justify-between gap-3 py-3 text-sm">
                <dt className="text-[var(--muted-foreground)]">
                  Học phí áp dụng{' '}
                  <span className="text-xs text-[var(--muted-foreground)]/80">
                    (lưu cố định BR09)
                  </span>
                </dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
                  {formatVnd(detail.applied_fee)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 text-sm">
                <dt className="text-[var(--muted-foreground)]">Mức giảm</dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
                  {detail.discount_percent}%
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 text-sm">
                <dt className="text-[var(--muted-foreground)]">Tiền giảm</dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
                  {detail.discount_amount > 0
                    ? `− ${formatVnd(detail.discount_amount)}`
                    : '0 đ'}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 text-sm">
                <dt className="text-[var(--foreground)]">Phải thu</dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
                  {formatVnd(detail.amount_due)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 text-sm">
                <dt className="text-[var(--foreground)]">Đã thu</dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[var(--success)]">
                  {formatVnd(detail.total_paid)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 border-t-2 border-[var(--border)] py-3.5">
                <dt className="text-base font-bold text-[var(--foreground)]">
                  Còn nợ lớp này
                </dt>
                <dd
                  className={`shrink-0 whitespace-nowrap text-xl font-extrabold tabular-nums ${
                    detail.balance > 0
                      ? 'text-[var(--warning-text)]'
                      : 'text-[var(--success)]'
                  }`}
                >
                  {formatVnd(detail.balance)}
                </dd>
              </div>
            </dl>
          </div>

          {isCashier && detail.balance <= 0 && (
            <AlertBanner
              variant="success"
              title="Đã thu đủ học phí"
              message="Đăng ký này đã thu đủ học phí (còn nợ 0 đ). Không thể lập thêm phiếu thu cho lượt đăng ký này."
            />
          )}

          {isCashier && (
            <div className="space-y-3 border-t border-[var(--border)] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[var(--foreground)]">
                  Phiếu đã lập ({detail.payments?.length ?? 0})
                </h3>
                <Link
                  href={`/payments?enrollment_id=${detail.enrollment_id}`}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--primary)] hover:text-[var(--primary-hover)] hover:underline print:hidden"
                >
                  <span>Xem sổ phiếu thu</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {!detail.payments || detail.payments.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white/40 px-4 py-5 text-sm text-[var(--muted-foreground)]">
                  Chưa có phiếu thu nào được lập cho lượt đăng ký này.
                </div>
              ) : (
                <ul className="glass-decorative divide-y divide-[var(--border)]/70 overflow-hidden rounded-2xl">
                  {detail.payments.map((payment) => (
                    <li key={payment.id}>
                      <Link
                        href={`/payments?id=${payment.id}`}
                        className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-white/45 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-[var(--primary)]">
                              {formatPaymentCode(payment.id)}
                            </span>
                            <Badge
                              variant={
                                PAYMENT_METHOD_BADGE_VARIANTS[payment.method]
                              }
                            >
                              {PAYMENT_METHOD_LABELS[payment.method]}
                            </Badge>
                          </div>
                          <p className="break-words text-xs text-[var(--muted-foreground)]">
                            {formatDateTimeVi(payment.paid_at)}
                            {payment.note ? ` · ${payment.note}` : ''}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5 text-sm font-bold tabular-nums text-[var(--foreground)]">
                          <span>{formatVnd(payment.amount)}</span>
                          <ChevronRight className="h-4 w-4 text-[var(--muted-foreground)]" />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {isAdvisor && (
            <AlertBanner
              variant="info"
              title="Chỉ xem · Liên hệ Thu ngân để lập phiếu thu."
              message="Nhân viên tư vấn được phép theo dõi số phải thu, đã thu và còn nợ theo quy tắc phân quyền. Lịch sử chi tiết từng phiếu thu và thao tác lập phiếu chỉ dành cho Thu ngân."
            />
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-4 print:hidden">
            {onBackToStudent && (
              <Button variant="secondary" onClick={onBackToStudent}>
                Về công nợ học viên
              </Button>
            )}
            <Button variant="secondary" onClick={onBackToList}>
              Về danh sách công nợ
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
