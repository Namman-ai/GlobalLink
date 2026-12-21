'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  Copy,
  Receipt,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  LoadingState,
} from '@/components/ui';
import type { EnrollmentDetail } from '@/services/enrollments.service';
import type { UserRole } from '@/types/database';
import {
  CLASS_STATUS_BADGE_VARIANTS,
  CLASS_STATUS_LABELS,
  formatDateVi,
  formatEnrollmentCode,
  formatVnd,
} from './format';

export interface EnrollmentDetailViewProps {
  detail: EnrollmentDetail | null;
  role: UserRole;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onRetry: () => void;
}

export function EnrollmentDetailView({
  detail,
  role,
  loading,
  error,
  onBack,
  onRetry,
}: EnrollmentDetailViewProps) {
  const [copied, setCopied] = useState(false);

  const isCashier = role === 'cashier';
  const isAcademic = role === 'academic';
  const isAdvisor = role === 'advisor';
  const showFinancials = isAdvisor || isCashier;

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
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Về danh sách đăng ký</span>
      </button>

      {loading && <LoadingState label="Đang tải chi tiết đăng ký..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải chi tiết đăng ký"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && detail && (
        <div className="glass-content space-y-6 rounded-3xl p-6 sm:p-7">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{formatEnrollmentCode(detail.id)}</Badge>
                {detail.class_status && (
                  <Badge
                    variant={CLASS_STATUS_BADGE_VARIANTS[detail.class_status]}
                  >
                    {CLASS_STATUS_LABELS[detail.class_status]}
                  </Badge>
                )}
                {detail.class_status === 'enrolling' &&
                  detail.remaining_seats === 0 && (
                    <Badge variant="warning">Hết chỗ</Badge>
                  )}
                {isCashier && <Badge variant="neutral">Phạm vi Thu ngân</Badge>}
              </div>
              <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
                Chi tiết đăng ký
              </h2>
              <p className="text-sm text-[var(--muted-foreground)]">
                {formatEnrollmentCode(detail.id)} · Ngày đăng ký{' '}
                {formatDateVi(detail.created_at)}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyId()}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary)] underline-offset-4 hover:text-[var(--primary-hover)] hover:underline"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-[var(--success)]" />
                    <span className="text-[var(--success)]">Đã sao chép mã đăng ký</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Sao chép mã đăng ký</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
              {isAdvisor && (
                <>
                  <Link
                    href={`/balances?enrollment_id=${detail.id}&student_id=${detail.student_id}`}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-white/75 px-4 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
                  >
                    <span>Xem công nợ</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={`/enrollments/new?student_id=${detail.student_id}`}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-4 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)]"
                  >
                    <BookOpenCheck className="h-4 w-4" />
                    <span>Đăng ký lớp mới</span>
                  </Link>
                </>
              )}
              {isCashier && (
                <>
                  <Link
                    href={`/balances?enrollment_id=${detail.id}&student_id=${detail.student_id}`}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-white/75 px-4 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
                  >
                    <span>Xem công nợ</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={`/payments?enrollment_id=${detail.id}`}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-white/75 px-4 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
                  >
                    <span>Phiếu thu</span>
                  </Link>
                  <Link
                    href={`/payments/new?enrollment_id=${detail.id}&student_id=${detail.student_id}`}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-4 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)]"
                  >
                    <Receipt className="h-4 w-4" />
                    <span>Lập phiếu thu</span>
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="space-y-4 border-t border-[var(--border)] pt-5">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Học viên
              </h3>
              <p className="mt-1 text-base font-bold text-[var(--foreground)]">
                {detail.student_code} · {detail.student_name}
              </p>

              {isCashier ? (
                <p className="mt-1 font-mono text-sm tabular-nums text-[var(--muted-foreground)]">
                  SĐT: {detail.student_phone?.trim() || 'Chưa cập nhật'}
                </p>
              ) : (
                <div className="mt-1 space-y-1 text-sm text-[var(--muted-foreground)]">
                  <p>
                    {detail.student_date_of_birth
                      ? `Sinh ${formatDateVi(detail.student_date_of_birth)}`
                      : 'Chưa có ngày sinh'}
                    {detail.student_age !== null
                      ? ` · ${detail.student_age} tuổi`
                      : ''}
                    {detail.student_phone
                      ? ` · ${detail.student_phone}`
                      : ''}
                  </p>
                  {detail.active_guardians &&
                  detail.active_guardians.length > 0 ? (
                    <p className="text-[var(--foreground)]/85">
                      Giám hộ:{' '}
                      {detail.active_guardians
                        .map(
                          (g) =>
                            `${g.full_name} (${g.relationship} · ${g.phone})`
                        )
                        .join('; ')}
                    </p>
                  ) : (
                    detail.student_age !== null &&
                    detail.student_age < 18 && (
                      <p className="font-medium text-[var(--warning-text)]">
                        Chưa ghi nhận người giám hộ đang liên hệ.
                      </p>
                    )
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-[var(--border)] pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Lớp học
              </h3>
              <p className="mt-1 text-base font-bold text-[var(--foreground)]">
                {detail.class_code} · {detail.course_name}
              </p>

              {!isCashier && (
                <div className="mt-1 space-y-0.5 text-sm text-[var(--muted-foreground)]">
                  {detail.program_name && (
                    <p>Chương trình: {detail.program_name}</p>
                  )}
                  <p>
                    {detail.start_date
                      ? `Khai giảng ${formatDateVi(detail.start_date)}`
                      : 'Chưa có ngày khai giảng'}
                    {detail.schedule_text ? ` · ${detail.schedule_text}` : ''}
                  </p>
                  {detail.enrolled_count !== null &&
                    detail.max_students !== null && (
                      <p className="tabular-nums">
                        Sĩ số {detail.enrolled_count}/{detail.max_students}
                        {detail.class_status
                          ? ` · ${CLASS_STATUS_LABELS[detail.class_status]}`
                          : ''}
                      </p>
                    )}
                </div>
              )}
            </div>

            <div className="border-t border-[var(--border)] pt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Học phí & Thanh toán
              </h3>

              {showFinancials ? (
                <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4 sm:px-5">
                  <div className="flex items-center justify-between gap-3 py-3 text-sm">
                    <dt className="text-[var(--muted-foreground)]">
                      Học phí áp dụng{' '}
                      <span className="text-xs opacity-75">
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
                    <dt className="font-semibold text-[var(--foreground)]">
                      Số phải thu
                    </dt>
                    <dd className="shrink-0 whitespace-nowrap text-base font-extrabold tabular-nums text-[var(--foreground)]">
                      {formatVnd(detail.amount_due)}
                    </dd>
                  </div>

                  {detail.total_paid !== null && detail.balance !== null && (
                    <>
                      <div className="flex items-center justify-between gap-3 py-3 text-sm">
                        <dt className="text-[var(--muted-foreground)]">Đã thu</dt>
                        <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[var(--success)]">
                          {formatVnd(detail.total_paid)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-3 text-sm">
                        <dt className="font-semibold text-[var(--foreground)]">Còn nợ</dt>
                        <dd
                          className={`shrink-0 whitespace-nowrap text-base font-extrabold tabular-nums ${
                            detail.balance > 0
                              ? 'text-[var(--warning-text)]'
                              : 'text-[var(--success)]'
                          }`}
                        >
                          {formatVnd(detail.balance)}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
              ) : (
                isAcademic && (
                  <div className="glass-decorative rounded-2xl px-4 py-3 text-sm text-[var(--muted-foreground)]">
                    Thông tin chi tiết học phí và công nợ thuộc phạm vi của Nhân
                    viên tư vấn và Thu ngân.
                  </div>
                )
              )}
            </div>
          </div>

          <div className="flex justify-end border-t border-[var(--border)] pt-4">
            <Button variant="secondary" onClick={onBack}>
              Quay lại danh sách
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
