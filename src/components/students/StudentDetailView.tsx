'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Pencil,
  Plus,
  Power,
  ShieldAlert,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  LoadingState,
} from '@/components/ui';
import type { StudentDetail } from '@/services/students.service';
import type { CashierStudent, Guardian } from '@/types/database';
import {
  CLASS_STATUS_BADGE_VARIANTS,
  CLASS_STATUS_LABELS,
  formatDateVi,
  formatVnd,
  isStudentDetail,
} from './format';

export interface StudentDetailViewProps {
  student: StudentDetail | CashierStudent | null;
  loading: boolean;
  error: string | null;
  successMessage: string | null;
  guardianActionError: string | null;
  canWrite: boolean;
  isCashier: boolean;
  onBack: () => void;
  onRetry: () => void;
  onEdit: () => void;
  onDismissSuccess: () => void;
  onDismissGuardianError: () => void;
  onAddGuardian: () => void;
  onEditGuardian: (guardian: Guardian) => void;
  onToggleGuardianActive: (
    guardian: Guardian,
    nextActive: boolean
  ) => Promise<boolean>;
}

export function StudentDetailView({
  student,
  loading,
  error,
  successMessage,
  guardianActionError,
  canWrite,
  isCashier,
  onBack,
  onRetry,
  onEdit,
  onDismissSuccess,
  onDismissGuardianError,
  onAddGuardian,
  onEditGuardian,
  onToggleGuardianActive,
}: StudentDetailViewProps) {
  const [guardianToToggle, setGuardianToToggle] = useState<Guardian | null>(
    null
  );
  const [togglingGuardian, setTogglingGuardian] = useState(false);

  async function handleConfirmToggleGuardian() {
    if (!guardianToToggle) {
      return;
    }
    setTogglingGuardian(true);
    try {
      await onToggleGuardianActive(
        guardianToToggle,
        !guardianToToggle.is_active
      );
      setGuardianToToggle(null);
    } finally {
      setTogglingGuardian(false);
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
        <span>Về danh sách học viên</span>
      </button>

      {loading && <LoadingState label="Đang tải hồ sơ học viên..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải hồ sơ học viên"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && student && (isCashier || !isStudentDetail(student)) && (
        <div className="glass-content space-y-6 rounded-3xl p-6 sm:p-7">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">{student.student_code}</Badge>
              <Badge variant="neutral">Phạm vi Thu ngân</Badge>
            </div>
            <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
              {student.full_name}
            </h2>
          </div>

          <AlertBanner
            variant="info"
            title="Thông tin tra cứu giới hạn (NFR03)"
            message="Vai trò Thu ngân chỉ xem mã học viên, họ và tên và số điện thoại liên hệ phục vụ lập phiếu thu và tra cứu công nợ."
          />

          <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4 sm:px-5">
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Mã học viên</dt>
              <dd className="font-mono text-sm font-semibold text-[var(--foreground)] sm:text-right">
                {student.student_code}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Họ và tên</dt>
              <dd className="text-sm font-semibold text-[var(--foreground)] sm:text-right">
                {student.full_name}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Số điện thoại</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-[var(--foreground)] sm:text-right">
                {student.phone?.trim() || 'Chưa cập nhật'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-4">
            <Link
              href={`/balances?student_id=${student.id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white/75 px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
            >
              <span>Tra cứu công nợ</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={`/payments/new?student_id=${student.id}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)]"
            >
              <span>Lập phiếu thu</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {!loading && !error && student && !isCashier && isStudentDetail(student) && (
        <div className="glass-content space-y-6 rounded-3xl p-6 sm:p-7">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{student.student_code}</Badge>
                <Badge variant={student.is_minor ? 'warning' : 'neutral'}>
                  {student.is_minor
                    ? `Dưới 18 tuổi (${student.age} tuổi)`
                    : `Từ 18 tuổi (${student.age} tuổi)`}
                </Badge>
                {student.needs_guardian && (
                  <Badge variant="danger">Thiếu người giám hộ</Badge>
                )}
              </div>
              <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
                {student.full_name}
              </h2>
            </div>

            {canWrite && (
              <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                <Link
                  href={`/enrollments/new?student_id=${student.id}`}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)]"
                >
                  <BookOpenCheck className="h-4 w-4" />
                  <span>Đăng ký lớp</span>
                </Link>
                <Link
                  href={`/balances?student_id=${student.id}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-white/75 px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
                >
                  <span>Xem công nợ</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Button variant="secondary" onClick={onEdit}>
                  <Pencil className="h-4 w-4" />
                  <span>Chỉnh sửa hồ sơ</span>
                </Button>
              </div>
            )}
          </div>

          {successMessage && (
            <AlertBanner
              variant="success"
              title="Lưu hồ sơ thành công"
              message={successMessage}
              onDismiss={onDismissSuccess}
            />
          )}

          {student.needs_guardian && (
            <AlertBanner
              variant="warning"
              title="Cần bổ sung người giám hộ (BR08)"
              message="Học viên dưới 18 tuổi và chưa có người giám hộ đang hoạt động. Không thể hoàn tất đăng ký lớp mới cho tới khi bổ sung thông tin người giám hộ."
            >
              {canWrite && (
                <div className="pt-1.5">
                  <Button variant="primary" size="sm" onClick={onAddGuardian}>
                    <Plus className="h-4 w-4" />
                    <span>Thêm người giám hộ</span>
                  </Button>
                </div>
              )}
            </AlertBanner>
          )}

          <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4 sm:px-5">
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Mã học viên</dt>
              <dd className="font-mono text-sm font-semibold text-[var(--foreground)] sm:text-right">
                {student.student_code}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Ngày sinh</dt>
              <dd className="text-sm font-semibold tabular-nums text-[var(--foreground)] sm:text-right">
                {formatDateVi(student.date_of_birth)} ({student.age} tuổi)
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Số điện thoại</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-[var(--foreground)] sm:text-right">
                {student.phone?.trim() || 'Chưa cập nhật'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-[var(--muted-foreground)]">Email</dt>
              <dd className="min-w-0 break-all text-sm font-semibold text-[var(--foreground)] sm:text-right">
                {student.email?.trim() || 'Chưa cập nhật'}
              </dd>
            </div>
          </dl>

          <div className="space-y-3 border-t border-[var(--border)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-extrabold tracking-[-0.015em] tabular-nums text-[var(--foreground)]">
                  Phụ huynh / Người giám hộ ({student.active_guardian_count} đang
                  liên hệ)
                </h3>
                {student.is_minor && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>Bắt buộc với học viên dưới 18 tuổi</span>
                  </span>
                )}
              </div>
              {canWrite && (
                <Button variant="secondary" size="sm" onClick={onAddGuardian}>
                  <Plus className="h-4 w-4" />
                  <span>Thêm người giám hộ</span>
                </Button>
              )}
            </div>

            {guardianActionError && (
              <AlertBanner
                variant="error"
                title="Không thể cập nhật người giám hộ"
                message={guardianActionError}
                onDismiss={onDismissGuardianError}
              />
            )}

            {student.guardians.length === 0 ? (
              <EmptyState
                title="Chưa có thông tin người giám hộ"
                description={
                  student.is_minor
                    ? 'Học viên dưới 18 tuổi cần được bổ sung ít nhất một phụ huynh hoặc người giám hộ trước khi đăng ký lớp.'
                    : 'Học viên đủ 18 tuổi nên không bắt buộc phải có người giám hộ.'
                }
                action={
                  canWrite ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={onAddGuardian}
                    >
                      <Plus className="h-4 w-4" />
                      <span>Thêm người giám hộ</span>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="glass-decorative divide-y divide-[var(--border)]/70 overflow-hidden rounded-2xl">
                {student.guardians.map((guardian) => (
                  <li
                    key={guardian.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--foreground)]">
                          {guardian.full_name}
                        </span>
                        <Badge variant="neutral">{guardian.relationship}</Badge>
                        <Badge
                          variant={guardian.is_active ? 'success' : 'neutral'}
                        >
                          {guardian.is_active
                            ? 'Đang liên hệ'
                            : 'Ngừng hoạt động'}
                        </Badge>
                      </div>
                      <p className="break-all text-xs text-[var(--muted-foreground)]">
                        <span className="font-mono tabular-nums">{guardian.phone}</span>
                        {guardian.email ? ` · ${guardian.email}` : ''}
                      </p>
                    </div>

                    {canWrite && (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onEditGuardian(guardian)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Sửa</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setGuardianToToggle(guardian)}
                        >
                          <Power className="h-3.5 w-3.5" />
                          <span>
                            {guardian.is_active
                              ? 'Ngừng liên hệ'
                              : 'Kích hoạt lại'}
                          </span>
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3 border-t border-[var(--border)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold tracking-[-0.015em] tabular-nums text-[var(--foreground)]">
                Lớp đã đăng ký ({student.enrollments.length})
              </h3>
              <Link
                href={`/enrollments?student_id=${student.id}`}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-[var(--primary)] hover:text-[var(--primary-hover)]"
              >
                <span>Xem tất cả đăng ký</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            </div>

            {student.enrollments.length === 0 ? (
              <EmptyState
                title="Chưa đăng ký lớp nào"
                description="Học viên hiện chưa có lượt đăng ký lớp học nào trong hệ thống."
              />
            ) : (
              <ul className="space-y-3">
                {student.enrollments.map((enrollment) => (
                  <li
                    key={enrollment.id}
                    className="glass-decorative rounded-2xl p-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--foreground)]">
                          {enrollment.class_code} ·{' '}
                          {enrollment.course_name || enrollment.course_code}
                        </span>
                        <Badge
                          variant={
                            CLASS_STATUS_BADGE_VARIANTS[enrollment.class_status]
                          }
                        >
                          {CLASS_STATUS_LABELS[enrollment.class_status]}
                        </Badge>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-3">
                        <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-[var(--foreground)]">
                          Phải thu: {formatVnd(enrollment.amount_due)}
                        </span>
                        <Link
                          href={`/enrollments?id=${enrollment.id}`}
                          className="whitespace-nowrap text-xs font-semibold text-[var(--primary)] hover:text-[var(--primary-hover)] hover:underline"
                        >
                          Chi tiết
                        </Link>
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">
                      Khai giảng {formatDateVi(enrollment.start_date)}
                      {enrollment.schedule_text
                        ? ` · ${enrollment.schedule_text}`
                        : ''}
                      {enrollment.discount_percent > 0
                        ? ` · Giảm ${enrollment.discount_percent}%`
                        : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <ConfirmDialog
            open={Boolean(guardianToToggle)}
            title={
              guardianToToggle?.is_active
                ? 'Ngừng liên hệ người giám hộ?'
                : 'Kích hoạt lại người giám hộ?'
            }
            description={
              guardianToToggle
                ? `${guardianToToggle.full_name} · ${guardianToToggle.relationship} · ${guardianToToggle.phone}`
                : undefined
            }
            warningText={
              guardianToToggle?.is_active
                ? student.is_minor && student.active_guardian_count <= 1
                  ? student.enrollments.length > 0
                    ? 'Học viên dưới 18 tuổi này đã đăng ký lớp và đây là người giám hộ đang liên hệ duy nhất. Hệ thống sẽ từ chối ngừng liên hệ theo quy tắc BR08.'
                    : 'Đây là người giám hộ đang liên hệ duy nhất của học viên dưới 18 tuổi. Sau khi ngừng liên hệ, học viên sẽ không thể đăng ký lớp mới cho tới khi bổ sung người giám hộ (BR08).'
                  : 'Thông tin người giám hộ vẫn được lưu giữ trong hồ sơ để đối chiếu lịch sử.'
                : 'Người giám hộ sẽ chuyển sang trạng thái Đang liên hệ.'
            }
            confirmLabel={
              guardianToToggle?.is_active
                ? 'Ngừng liên hệ'
                : 'Kích hoạt lại'
            }
            cancelLabel="Quay lại"
            variant={guardianToToggle?.is_active ? 'danger' : 'primary'}
            loading={togglingGuardian}
            onConfirm={handleConfirmToggleGuardian}
            onCancel={() => setGuardianToToggle(null)}
          />
        </div>
      )}
    </div>
  );
}
