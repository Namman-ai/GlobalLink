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
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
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
        <div className="glass-content space-y-6 rounded-3xl p-6 sm:p-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{course.code}</Badge>
                <Badge variant={course.is_active ? 'success' : 'neutral'}>
                  {course.is_active ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                </Badge>
              </div>
              <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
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

          <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4 sm:px-5">
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Chương trình</dt>
              <dd className="text-sm font-semibold text-[var(--foreground)]">
                {course.program_name || '—'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <dt className="shrink-0 text-sm text-[var(--muted-foreground)]">Mã khóa học</dt>
              <dd className="min-w-0 break-all font-mono text-sm font-semibold text-[var(--foreground)] sm:text-right">
                {course.code}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Trạng thái</dt>
              <dd className="text-sm font-semibold text-[var(--foreground)]">
                {course.is_active ? 'Đang hoạt động' : 'Ngừng hoạt động'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Trình độ</dt>
              <dd className="text-sm font-semibold text-[var(--foreground)]">
                {course.level}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Thời lượng</dt>
              <dd className="text-sm font-semibold tabular-nums text-[var(--foreground)]">
                {formatDurationWeeks(course.duration_weeks)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Học phí niêm yết</dt>
              <dd className="text-sm font-semibold tabular-nums text-[var(--foreground)]">
                {formatVnd(course.list_price)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-[var(--muted-foreground)]">Số lớp đã mở</dt>
              <dd className="text-sm font-semibold tabular-nums text-[var(--foreground)]">
                {course.class_count} lớp
              </dd>
            </div>
            {course.enrollment_count !== null && (
              <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-sm text-[var(--muted-foreground)]">Số lượt đăng ký</dt>
                <dd className="text-sm font-semibold tabular-nums text-[var(--foreground)]">
                  {course.enrollment_count} lượt đăng ký
                </dd>
              </div>
            )}
          </dl>

          <div className="space-y-1.5 border-t border-[var(--border)] pt-4">
            <h3 className="text-sm font-bold text-[var(--foreground)]">Mô tả</h3>
            <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
              {course.description?.trim()
                ? course.description
                : 'Chưa có mô tả chi tiết cho khóa học này.'}
            </p>
          </div>

          {canWrite && (
            <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-4">
              {course.is_active && (
                <Link
                  href="/classes"
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)]"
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
