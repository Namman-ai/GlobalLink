'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, CalendarPlus, Pencil, Power } from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  LoadingState,
} from '@/components/ui';
import type { CourseDetail } from '@/services/catalog.service';
import { formatDurationWeeks, formatVnd, readApiResponse } from './format';

export interface CourseDetailViewProps {
  course: CourseDetail | null;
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

export function CourseDetailView({
  course,
  loading,
  error,
  successMessage,
  canWrite,
  onBack,
  onRetry,
  onEdit,
  onToggleActive,
  onDismissSuccess,
}: CourseDetailViewProps) {
  const [confirmToggleOpen, setConfirmToggleOpen] = useState(false);
  const [toggling, setToggling] = useState(false);

  async function handleConfirmToggle() {
    if (!course) {
      return;
    }
    setToggling(true);
    try {
      await onToggleActive(!course.is_active);
      setConfirmToggleOpen(false);
    } finally {
      setToggling(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Về danh sách khóa học</span>
      </button>

      {loading && <LoadingState label="Đang tải chi tiết khóa học..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải chi tiết khóa học"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && course && (
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{course.code}</Badge>
                <Badge variant={course.is_active ? 'success' : 'neutral'}>
                  {course.is_active ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                </Badge>
              </div>
              <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {course.name}
              </h2>
            </div>

            {canWrite && (
              <Button variant="primary" onClick={onEdit} className="shrink-0 self-start">
                <Pencil className="h-4 w-4" />
                <span>Sửa khóa học</span>
              </Button>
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

          {!course.program_is_active && (
            <AlertBanner
              variant="warning"
              title="Chương trình đang ngừng hoạt động"
              message={`Chương trình "${course.program_name}" hiện đang ngừng hoạt động, nên khóa học này sẽ không hiển thị trong danh sách công khai cho chatbot.`}
            />
          )}

          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4">
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Chương trình</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {course.program_name || '—'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-slate-500">Mã khóa học</dt>
              <dd className="min-w-0 break-all font-mono text-sm font-semibold text-slate-900 sm:text-right">
                {course.code}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Trạng thái</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {course.is_active ? 'Đang hoạt động' : 'Ngừng hoạt động'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Trình độ</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {course.level}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Thời lượng</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {formatDurationWeeks(course.duration_weeks)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Học phí niêm yết</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {formatVnd(course.list_price)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Số lớp đã mở</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {course.class_count} lớp
              </dd>
            </div>
            {course.enrollment_count !== null && (
              <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-sm text-slate-500">Số lượt đăng ký</dt>
                <dd className="text-sm font-semibold text-slate-900">
                  {course.enrollment_count} lượt đăng ký
                </dd>
              </div>
            )}
          </dl>

          <div className="space-y-1.5 border-t border-slate-100 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">Mô tả</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              {course.description?.trim()
                ? course.description
                : 'Chưa có mô tả chi tiết cho khóa học này.'}
            </p>
          </div>

          {canWrite && (
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
              {course.is_active && (
                <Link
                  href="/classes"
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span>Mở lớp học</span>
                </Link>
              )}

              <Button
                variant={course.is_active ? 'secondary' : 'primary'}
                onClick={() => setConfirmToggleOpen(true)}
              >
                <Power className="h-4 w-4" />
                <span>
                  {course.is_active ? 'Ngừng hoạt động' : 'Kích hoạt lại'}
                </span>
              </Button>
            </div>
          )}

          <ConfirmDialog
            open={confirmToggleOpen}
            title={
              course.is_active
                ? 'Ngừng hoạt động khóa học?'
                : 'Kích hoạt lại khóa học?'
            }
            description={`${course.name} · ${course.program_name}`}
            warningText={
              course.is_active
                ? course.has_enrollments
                  ? `Khóa học đã có ${course.enrollment_count} lượt đăng ký. Hệ thống giữ lại khóa học cùng các lớp và đăng ký đã có (BR03), và ẩn khóa học khỏi danh sách công khai.`
                  : 'Hệ thống giữ lại khóa học cùng các lớp đã có (BR03). Khóa học sẽ không còn hiển thị trong danh sách công khai.'
                : 'Khóa học sẽ hoạt động trở lại và có thể mở lớp mới.'
            }
            confirmLabel={
              course.is_active ? 'Ngừng hoạt động' : 'Kích hoạt lại'
            }
            cancelLabel="Quay lại"
            variant={course.is_active ? 'danger' : 'primary'}
            loading={toggling}
            onConfirm={handleConfirmToggle}
            onCancel={() => setConfirmToggleOpen(false)}
          />
        </div>
      )}
    </div>
  );
}

export async function toggleCourseActiveState(
  courseId: string,
  isActive: boolean
) {
  const response = await fetch(`/api/courses/${courseId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_active: isActive }),
  });
  return readApiResponse(response);
}
