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
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 print:hidden"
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
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs print:border-slate-300 print:shadow-none">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{formatPaymentCode(detail.id)}</Badge>
                <Badge variant={PAYMENT_METHOD_BADGE_VARIANTS[detail.method]}>
                  {PAYMENT_METHOD_LABELS[detail.method]}
                </Badge>
                <Badge variant="neutral">Không sửa/xóa (BR12)</Badge>
              </div>
              <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                Chi tiết phiếu thu
              </h2>
              <p className="text-sm text-slate-600">
                {formatPaymentCode(detail.id)} · Thu lúc{' '}
                {formatDateTimeVi(detail.paid_at)}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyId()}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 underline-offset-4 hover:text-blue-700 hover:underline print:hidden"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span className="text-emerald-700">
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
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  <Receipt className="h-4 w-4" />
                  <span>Thu tiếp</span>
                </Link>
              )}
            </div>
          </div>

          <div className="space-y-4 border-t border-slate-100 pt-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Học viên &amp; Lượt đăng ký
                </h3>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {detail.student_name || 'Học viên'} ·{' '}
                  <span className="font-mono">{detail.student_code}</span>
                </p>
                <p className="mt-0.5 text-sm text-slate-600">
                  <span className="font-mono font-medium text-slate-800">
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
                  className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline"
                >
                  <span>Xem công nợ</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={`/enrollments?id=${detail.enrollment_id}`}
                  className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline"
                >
                  <span>Xem đăng ký</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Thông tin phiếu thu
              </h3>
              <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4">
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-slate-600">Mã phiếu</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {formatPaymentCode(detail.id)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-slate-600">Thời điểm</dt>
                  <dd className="font-semibold text-slate-900">
                    {formatDateTimeVi(detail.paid_at)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-slate-600">Người lập</dt>
                  <dd className="font-semibold text-slate-900">
                    {detail.created_by_name ?? 'Thu ngân'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-slate-600">Phương thức</dt>
                  <dd className="font-semibold text-slate-900">
                    {PAYMENT_METHOD_LABELS[detail.method]}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3 py-3 text-sm">
                  <dt className="shrink-0 text-slate-600">Ghi chú</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-slate-800">
                    {detail.note ?? 'Không có ghi chú'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3.5 text-sm">
                  <dt className="font-semibold text-slate-900">Số tiền thu</dt>
                  <dd className="shrink-0 whitespace-nowrap text-lg font-bold text-blue-700">
                    {formatVnd(detail.amount)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Đối chiếu công nợ lớp này
              </h3>
              <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-4">
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-slate-600">Số phải thu</dt>
                  <dd className="shrink-0 whitespace-nowrap font-semibold text-slate-900">
                    {formatVnd(detail.amount_due)}
                  </dd>
                </div>
                {detail.balance_after_payment !== null && (
                  <div className="flex items-center justify-between gap-3 py-3 text-sm">
                    <dt className="font-medium text-slate-800">
                      Nợ lớp này sau lần thu
                    </dt>
                    <dd
                      className={`shrink-0 whitespace-nowrap text-base font-bold ${
                        detail.balance_after_payment > 0
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatVnd(detail.balance_after_payment)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 py-3 text-sm">
                  <dt className="text-slate-600">Còn nợ hiện tại</dt>
                  <dd className="flex flex-wrap items-center justify-end gap-2 font-semibold">
                    <span
                      className={`whitespace-nowrap ${
                        detail.enrollment_balance > 0
                          ? 'text-amber-700'
                          : 'text-emerald-700'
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

          <div className="flex justify-end border-t border-slate-100 pt-4 print:hidden">
            <Button variant="secondary" onClick={onBack}>
              Quay lại sổ phiếu thu
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
