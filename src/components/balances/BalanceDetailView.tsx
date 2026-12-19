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
      <div className="flex flex-wrap items-center gap-4 print:hidden">
        {onBackToStudent ? (
          <button
            type="button"
            onClick={onBackToStudent}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Về công nợ học viên</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Về danh sách công nợ</span>
          </button>
        )}

        {onBackToStudent && (
          <button
            type="button"
            onClick={onBackToList}
            className="text-sm text-slate-500 underline-offset-4 transition-colors hover:text-slate-800 hover:underline"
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
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs print:border-slate-300 print:shadow-none">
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

              <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                Chi tiết công nợ
              </h2>

              <p className="text-base font-semibold text-slate-900">
                {detail.student_name} ·{' '}
                <span className="font-mono text-sm font-semibold text-slate-700">
                  {detail.student_code}
                </span>
                {detail.student_phone && (
                  <span className="font-mono text-sm font-normal text-slate-500">
                    {' '}
                    · {detail.student_phone}
                  </span>
                )}
              </p>

              <p className="text-sm text-slate-600">
                <Link
                  href={`/enrollments?id=${detail.enrollment_id}`}
                  className="inline-flex items-center gap-0.5 font-mono font-semibold text-blue-600 underline underline-offset-4 hover:text-blue-700"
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
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 underline-offset-4 hover:text-blue-700 hover:underline print:hidden"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span className="text-emerald-700">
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
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  <Receipt className="h-4 w-4" />
                  <span>Lập phiếu thu</span>
                </Link>
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 pt-5">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Đối chiếu học phí và công nợ
            </h3>
            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4">
              <div className="flex items-center justify-between gap-3 py-3 text-sm">
                <dt className="text-slate-600">
                  Học phí áp dụng{' '}
                  <span className="text-xs text-slate-400">
                    (lưu cố định BR09)
                  </span>
                </dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold text-slate-900">
                  {formatVnd(detail.applied_fee)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 text-sm">
                <dt className="text-slate-600">Mức giảm</dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold text-slate-900">
                  {detail.discount_percent}%
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 text-sm">
                <dt className="text-slate-600">Tiền giảm</dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold text-slate-900">
                  {detail.discount_amount > 0
                    ? `− ${formatVnd(detail.discount_amount)}`
                    : '0 đ'}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 text-sm">
                <dt className="text-slate-700">Phải thu</dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold text-slate-900">
                  {formatVnd(detail.amount_due)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 text-sm">
                <dt className="text-slate-700">Đã thu</dt>
                <dd className="shrink-0 whitespace-nowrap font-semibold text-emerald-700">
                  {formatVnd(detail.total_paid)}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 border-t-2 border-slate-300 py-3.5">
                <dt className="text-base font-bold text-slate-900">
                  Còn nợ lớp này
                </dt>
                <dd
                  className={`shrink-0 whitespace-nowrap text-xl font-bold ${
                    detail.balance > 0 ? 'text-amber-700' : 'text-emerald-700'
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
            <div className="space-y-3 border-t border-slate-200 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Phiếu đã lập ({detail.payments?.length ?? 0})
                </h3>
                <Link
                  href={`/payments?enrollment_id=${detail.enrollment_id}`}
                  className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline print:hidden"
                >
                  <span>Xem sổ phiếu thu</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {!detail.payments || detail.payments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm text-slate-600">
                  Chưa có phiếu thu nào được lập cho lượt đăng ký này.
                </div>
              ) : (
                <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                  {detail.payments.map((payment) => (
                    <li key={payment.id}>
                      <Link
                        href={`/payments?id=${payment.id}`}
                        className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-blue-700">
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
                          <p className="break-words text-xs text-slate-500">
                            {formatDateTimeVi(payment.paid_at)}
                            {payment.note ? ` · ${payment.note}` : ''}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5 text-sm font-bold text-slate-900">
                          <span>{formatVnd(payment.amount)}</span>
                          <ChevronRight className="h-4 w-4 text-slate-400" />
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

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4 print:hidden">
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
