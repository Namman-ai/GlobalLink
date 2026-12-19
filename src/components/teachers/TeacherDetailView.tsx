'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, Pencil, Power } from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  LoadingState,
} from '@/components/ui';
import type { TeacherDetail } from '@/services/teachers.service';
import {
  CLASS_STATUS_BADGE_VARIANTS,
  CLASS_STATUS_LABELS,
  formatDateVi,
  isActiveClassStatus,
  readApiResponse,
} from './format';

export interface TeacherDetailViewProps {
  teacher: TeacherDetail | null;
  loading: boolean;
  error: string | null;
  successMessage: string | null;
  canWrite: boolean;
  onBack: () => void;
  onRetry: () => void;
  onEdit: () => void;
  onToggleActive: (nextActive: boolean) => Promise<void>;
  onDismissSuccess: () => void;
}

export function TeacherDetailView({
  teacher,
  loading,
  error,
  successMessage,
  canWrite,
  onBack,
  onRetry,
  onEdit,
  onToggleActive,
  onDismissSuccess,
}: TeacherDetailViewProps) {
  const [confirmToggleOpen, setConfirmToggleOpen] = useState(false);
  const [toggling, setToggling] = useState(false);

  async function handleConfirmToggle() {
    if (!teacher) {
      return;
    }
    setToggling(true);
    try {
      await onToggleActive(!teacher.is_active);
      setConfirmToggleOpen(false);
    } finally {
      setToggling(false);
    }
  }

  const activeClasses = (teacher?.classes ?? []).filter((cls) =>
    isActiveClassStatus(cls.status)
  );
  const pastClasses = (teacher?.classes ?? []).filter(
    (cls) => !isActiveClassStatus(cls.status)
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Về danh sách giáo viên</span>
      </button>

      {loading && <LoadingState label="Đang tải chi tiết giáo viên..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải chi tiết giáo viên"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && teacher && (
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={teacher.is_active ? 'success' : 'neutral'}>
                  {teacher.is_active ? 'Đang làm việc' : 'Đã nghỉ'}
                </Badge>
                {teacher.expertise && (
                  <Badge variant="info">{teacher.expertise}</Badge>
                )}
              </div>
              <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {teacher.full_name}
              </h2>
            </div>

            {canWrite && (
              <div className="flex flex-wrap items-center gap-2 md:shrink-0">
                <Button variant="primary" onClick={onEdit}>
                  <Pencil className="h-4 w-4" />
                  <span>Sửa thông tin</span>
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setConfirmToggleOpen(true)}
                >
                  <Power className="h-4 w-4" />
                  <span>
                    {teacher.is_active
                      ? 'Đánh dấu đã nghỉ'
                      : 'Đưa lại làm việc'}
                  </span>
                </Button>
              </div>
            )}
          </div>

          {successMessage && (
            <AlertBanner
              variant="success"
              title="Cập nhật thành công"
              message={successMessage}
              onDismiss={onDismissSuccess}
            />
          )}

          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4">
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Trạng thái làm việc</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {teacher.is_active ? 'Đang làm việc' : 'Đã nghỉ'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-slate-500">Chuyên môn giảng dạy</dt>
              <dd className="min-w-0 break-words text-sm font-semibold text-slate-900 sm:text-right">
                {teacher.expertise?.trim() || 'Chưa cập nhật'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-slate-500">Số điện thoại</dt>
              <dd className="font-mono text-sm font-semibold text-slate-900 sm:text-right">
                {teacher.phone?.trim() || 'Chưa cập nhật'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-slate-500">Email</dt>
              <dd className="min-w-0 break-all text-sm font-semibold text-slate-900 sm:text-right">
                {teacher.email?.trim() || 'Chưa cập nhật'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Tài khoản đăng nhập</dt>
              <dd className="text-sm text-slate-600">
                Không có — dữ liệu danh mục
              </dd>
            </div>
          </dl>

          <div className="space-y-3 border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Lớp đang phụ trách ({activeClasses.length})
              </h3>
            </div>

            {activeClasses.length === 0 ? (
              <EmptyState
                title="Chưa phụ trách lớp đang hoạt động"
                description="Giáo viên hiện chưa được gán vào lớp nào ở trạng thái chuẩn bị, đang tuyển sinh hoặc đang học."
              />
            ) : (
              <ul className="space-y-3">
                {activeClasses.map((cls) => (
                  <li
                    key={cls.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {cls.code} · {cls.course_name || cls.course_code}
                        </span>
                        <Badge variant={CLASS_STATUS_BADGE_VARIANTS[cls.status]}>
                          {CLASS_STATUS_LABELS[cls.status]}
                        </Badge>
                      </div>
                      <Link
                        href="/classes"
                        className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
                      >
                        <span>Xem lớp học</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600">
                      Khai giảng {formatDateVi(cls.start_date)}
                      {cls.schedule_text ? ` · ${cls.schedule_text}` : ''}
                      {` · Sĩ số tối đa ${cls.max_students} học viên`}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {pastClasses.length > 0 && (
              <div className="pt-2">
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Lớp đã kết thúc / đã hủy ({pastClasses.length})
                </h4>
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {pastClasses.map((cls) => (
                    <li
                      key={cls.id}
                      className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800">
                          {cls.code} · {cls.course_name || cls.course_code}
                        </span>
                        <p className="text-xs text-slate-500">
                          Khai giảng {formatDateVi(cls.start_date)}
                          {cls.schedule_text ? ` · ${cls.schedule_text}` : ''}
                        </p>
                      </div>
                      <div className="shrink-0 self-start sm:self-auto">
                        <Badge variant={CLASS_STATUS_BADGE_VARIANTS[cls.status]}>
                          {CLASS_STATUS_LABELS[cls.status]}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <ConfirmDialog
            open={confirmToggleOpen}
            title={
              teacher.is_active
                ? 'Đánh dấu giáo viên đã nghỉ?'
                : 'Đưa giáo viên lại làm việc?'
            }
            description={teacher.full_name}
            warningText={
              teacher.is_active
                ? activeClasses.length > 0
                  ? `Giáo viên hiện đang phụ trách ${activeClasses.length} lớp đang hoạt động. Hệ thống vẫn giữ liên kết với các lớp hiện có và chỉ cập nhật trạng thái làm việc trong danh mục.`
                  : 'Hệ thống giữ lại toàn bộ dữ liệu giáo viên và lịch sử lớp đã phụ trách.'
                : 'Giáo viên sẽ hiển thị trạng thái Đang làm việc và sẵn sàng được phân công lớp mới.'
            }
            confirmLabel={
              teacher.is_active ? 'Đánh dấu đã nghỉ' : 'Đưa lại làm việc'
            }
            cancelLabel="Quay lại"
            variant={teacher.is_active ? 'danger' : 'primary'}
            loading={toggling}
            onConfirm={handleConfirmToggle}
            onCancel={() => setConfirmToggleOpen(false)}
          />
        </div>
      )}
    </div>
  );
}

export async function toggleTeacherActiveState(
  teacherId: string,
  isActive: boolean
) {
  const response = await fetch(`/api/teachers/${teacherId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_active: isActive }),
  });
  return readApiResponse(response);
}
