'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Pencil,
  UserPlus,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  LoadingState,
} from '@/components/ui';
import type { ClassDetail } from '@/services/classes.service';
import type { ClassStatus } from '@/types/database';
import {
  CLASS_STATUS_BADGE_VARIANTS,
  CLASS_STATUS_DESCRIPTIONS,
  CLASS_STATUS_LABELS,
  CLASS_TRANSITION_ACTION_LABELS,
  formatDateVi,
  formatVnd,
  readApiResponse,
} from './format';

export interface ClassDetailViewProps {
  classDetail: ClassDetail | null;
  loading: boolean;
  error: string | null;
  successMessage: string | null;
  canWrite: boolean;
  canEnroll: boolean;
  onBack: () => void;
  onRetry: () => void;
  onEdit: () => void;
  onTransitionStatus: (targetStatus: ClassStatus) => Promise<void>;
  onDismissSuccess: () => void;
}

export function ClassDetailView({
  classDetail,
  loading,
  error,
  successMessage,
  canWrite,
  canEnroll,
  onBack,
  onRetry,
  onEdit,
  onTransitionStatus,
  onDismissSuccess,
}: ClassDetailViewProps) {
  const [pendingTargetStatus, setPendingTargetStatus] =
    useState<ClassStatus | null>(null);
  const [transitioning, setTransitioning] = useState(false);

  async function handleConfirmTransition() {
    if (!pendingTargetStatus) {
      return;
    }
    setTransitioning(true);
    try {
      await onTransitionStatus(pendingTargetStatus);
      setPendingTargetStatus(null);
    } finally {
      setTransitioning(false);
    }
  }

  const isTerminalStatus =
    classDetail?.status === 'completed' || classDetail?.status === 'cancelled';

  const seatPercent =
    classDetail && classDetail.max_students > 0
      ? Math.min(
          100,
          Math.round(
            (classDetail.enrolled_count / classDetail.max_students) * 100
          )
        )
      : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Về danh sách lớp học</span>
      </button>

      {loading && <LoadingState label="Đang tải chi tiết lớp học..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải chi tiết lớp học"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && classDetail && (
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={CLASS_STATUS_BADGE_VARIANTS[classDetail.status]}
                >
                  {CLASS_STATUS_LABELS[classDetail.status]}
                </Badge>
                {classDetail.course_code && (
                  <Badge variant="neutral">{classDetail.course_code}</Badge>
                )}
                {classDetail.status === 'enrolling' && classDetail.is_full && (
                  <Badge variant="warning">Hết chỗ</Badge>
                )}
              </div>
              <h2 className="break-words text-xl font-bold text-slate-900 sm:text-2xl">
                {classDetail.code}
              </h2>
              <p className="text-sm text-slate-600">
                {classDetail.course_name}
                {classDetail.program_name
                  ? ` · ${classDetail.program_name}`
                  : ''}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {canWrite && !isTerminalStatus && (
                <Button variant="primary" onClick={onEdit}>
                  <Pencil className="h-4 w-4" />
                  <span>Sửa thông tin</span>
                </Button>
              )}
              {canEnroll &&
                classDetail.status === 'enrolling' &&
                !classDetail.is_full && (
                  <Link
                    href={`/enrollments/new?class_id=${classDetail.id}`}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>Đăng ký học viên</span>
                  </Link>
                )}
            </div>
          </div>

          {successMessage && (
            <AlertBanner
              variant="success"
              title="Cập nhật thành công"
              message={successMessage}
              onDismiss={onDismissSuccess}
            />
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-medium text-slate-700">
                Sĩ số lớp (theo BR06)
              </span>
              <span className="font-semibold text-slate-900">
                {classDetail.enrolled_count}/{classDetail.max_students} học viên
                {' · '}
                {classDetail.remaining_seats > 0 ? (
                  <span className="text-emerald-700">
                    Còn {classDetail.remaining_seats} chỗ
                  </span>
                ) : (
                  <span className="text-amber-700">Đã đủ sĩ số</span>
                )}
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full transition-all ${
                  classDetail.is_full ? 'bg-amber-500' : 'bg-blue-600'
                }`}
                style={{ width: `${seatPercent}%` }}
              />
            </div>
          </div>

          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4">
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-slate-500">Khóa học</dt>
              <dd className="min-w-0 break-words text-sm font-semibold text-slate-900 sm:text-right">
                {classDetail.course_code} · {classDetail.course_name}
                {classDetail.course_level
                  ? ` (${classDetail.course_level} · ${classDetail.course_duration_weeks} tuần · ${formatVnd(classDetail.course_list_price)})`
                  : ''}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-slate-500">Giáo viên phụ trách</dt>
              <dd className="min-w-0 break-words text-sm font-semibold text-slate-900 sm:text-right">
                {classDetail.teacher_name ? (
                  <span>
                    {classDetail.teacher_name}
                    {classDetail.teacher_expertise
                      ? ` · ${classDetail.teacher_expertise}`
                      : ''}
                    {classDetail.teacher_phone
                      ? ` (${classDetail.teacher_phone})`
                      : ''}
                  </span>
                ) : (
                  <span className="font-medium text-amber-700">
                    Chưa phân công
                  </span>
                )}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-slate-500">Ngày khai giảng</dt>
              <dd className="min-w-0 break-words text-sm font-semibold text-slate-900 sm:text-right">
                {formatDateVi(classDetail.start_date)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-slate-500">Lịch học</dt>
              <dd className="min-w-0 break-words text-sm font-semibold text-slate-900 sm:text-right">
                {classDetail.schedule_text?.trim() || 'Chưa cập nhật'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-slate-500">Trạng thái lớp</dt>
              <dd className="min-w-0 break-words text-sm text-slate-700 sm:text-right">
                <span className="font-semibold text-slate-900">
                  {CLASS_STATUS_LABELS[classDetail.status]}
                </span>
                <span className="block text-xs text-slate-500">
                  {CLASS_STATUS_DESCRIPTIONS[classDetail.status]}
                </span>
              </dd>
            </div>
          </dl>

          {classDetail.status === 'preparing' && !classDetail.teacher_id && (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Lớp chưa có giáo viên phụ trách. Cần gán giáo viên trước khi
                  chuyển sang trạng thái Đang tuyển sinh (BR04).
                </span>
              </div>
              {canWrite && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onEdit}
                  className="shrink-0"
                >
                  Gán giáo viên
                </Button>
              )}
            </div>
          )}

          {canWrite && (
            <div className="space-y-3 border-t border-slate-100 pt-5">
              <h3 className="text-base font-bold text-slate-900">
                Chuyển trạng thái lớp
              </h3>

              {isTerminalStatus ? (
                <p className="text-sm text-slate-600">
                  Lớp đang ở trạng thái cuối ({CLASS_STATUS_LABELS[classDetail.status]}
                  ), không thể chuyển sang trạng thái khác.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {classDetail.allowed_next_statuses.map((nextStatus) => {
                      const missingTeacherForEnroll =
                        nextStatus === 'enrolling' && !classDetail.teacher_id;
                      const cannotCancelEnrolled =
                        classDetail.status === 'enrolling' &&
                        nextStatus === 'cancelled' &&
                        classDetail.enrolled_count > 0;
                      const disabled =
                        missingTeacherForEnroll || cannotCancelEnrolled;

                      return (
                        <Button
                          key={nextStatus}
                          variant={
                            nextStatus === 'cancelled' ? 'danger' : 'secondary'
                          }
                          disabled={disabled}
                          onClick={() => setPendingTargetStatus(nextStatus)}
                        >
                          <span>
                            {CLASS_TRANSITION_ACTION_LABELS[nextStatus]}
                          </span>
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      );
                    })}
                  </div>

                  {classDetail.status === 'enrolling' &&
                    classDetail.enrolled_count > 0 && (
                      <p className="text-xs text-amber-700">
                        Không thể hủy lớp đang tuyển sinh đã có học viên đăng ký
                        ({classDetail.enrolled_count} học viên).
                      </p>
                    )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-3 border-t border-slate-100 pt-5">
            {classDetail.enrollments === null ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                Số liệu sĩ số ({classDetail.enrolled_count}/
                {classDetail.max_students}) được tổng hợp từ hệ thống. Thông
                tin chi tiết từng học viên đăng ký thuộc phạm vi của Nhân viên
                học vụ và Tư vấn.
              </div>
            ) : (
              <>
                <h3 className="text-base font-bold text-slate-900">
                  Học viên đã đăng ký ({classDetail.enrollments.length})
                </h3>

                {classDetail.enrollments.length === 0 ? (
                  <EmptyState
                    title="Chưa có học viên đăng ký"
                    description="Danh sách học viên ghi danh vào lớp này sẽ hiển thị tại đây."
                  />
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {classDetail.enrollments.map((enrollment) => (
                      <li
                        key={enrollment.id}
                        className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">
                            {enrollment.student_code} ·{' '}
                            {enrollment.student_name}
                          </p>
                          <p className="text-xs text-slate-500">
                            Đăng ký ngày {formatDateVi(enrollment.created_at)}
                            {enrollment.discount_percent > 0
                              ? ` · Giảm ${enrollment.discount_percent}%`
                              : ''}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold text-slate-800">
                          {formatVnd(enrollment.amount_due)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          <ConfirmDialog
            open={pendingTargetStatus !== null}
            title={
              pendingTargetStatus
                ? `Xác nhận ${CLASS_TRANSITION_ACTION_LABELS[pendingTargetStatus].toLowerCase()}?`
                : ''
            }
            description={
              pendingTargetStatus
                ? `Lớp ${classDetail.code} (${classDetail.course_name})`
                : undefined
            }
            details={
              pendingTargetStatus
                ? [
                    { label: 'Mã lớp', value: classDetail.code },
                    {
                      label: 'Trạng thái mới',
                      value: `${CLASS_STATUS_LABELS[classDetail.status]} → ${CLASS_STATUS_LABELS[pendingTargetStatus]}`,
                    },
                    {
                      label: 'Giáo viên',
                      value: classDetail.teacher_name ?? 'Chưa phân công',
                    },
                    {
                      label: 'Sĩ số hiện tại',
                      value: `${classDetail.enrolled_count}/${classDetail.max_students}`,
                    },
                  ]
                : undefined
            }
            warningText={
              pendingTargetStatus === 'cancelled' ||
              pendingTargetStatus === 'completed'
                ? 'Sau khi chuyển sang trạng thái này, lớp sẽ không thể chuyển ngược lại.'
                : pendingTargetStatus === 'enrolling'
                  ? 'Sau khi mở tuyển sinh, Nhân viên tư vấn có thể ghi danh học viên vào lớp này.'
                  : pendingTargetStatus === 'in_progress'
                    ? 'Khi chuyển sang Đang học, lớp sẽ ngừng nhận đăng ký mới.'
                    : undefined
            }
            confirmLabel={
              pendingTargetStatus
                ? CLASS_TRANSITION_ACTION_LABELS[pendingTargetStatus]
                : 'Xác nhận'
            }
            cancelLabel="Quay lại"
            variant={pendingTargetStatus === 'cancelled' ? 'danger' : 'primary'}
            loading={transitioning}
            onConfirm={handleConfirmTransition}
            onCancel={() => setPendingTargetStatus(null)}
          />
        </div>
      )}
    </div>
  );
}

export async function postClassStatusTransition(
  classId: string,
  targetStatus: ClassStatus
) {
  const response = await fetch(`/api/classes/${classId}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: targetStatus }),
  });
  return readApiResponse<ClassDetail>(response);
}
