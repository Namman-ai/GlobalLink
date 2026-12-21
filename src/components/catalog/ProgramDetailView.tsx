'use client';

import { useState } from 'react';
import { ArrowLeft, ChevronRight, Pencil, Plus, Power } from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  LoadingState,
} from '@/components/ui';
import type { CourseListItem, ProgramDetail } from '@/services/catalog.service';
import { formatDurationWeeks, formatVnd, readApiResponse } from './format';

export interface ProgramDetailViewProps {
  program: ProgramDetail | null;
  loading: boolean;
  error: string | null;
  successMessage: string | null;
  canWrite: boolean;
  onBack: () => void;
  onRetry: () => void;
  onEdit: () => void;
  onAddCourse: (programId: string) => void;
  onSelectCourse: (course: CourseListItem) => void;
  onToggleActive: (nextActive: boolean) => Promise<void>;
  onDismissSuccess: () => void;
}

export function ProgramDetailView({
  program,
  loading,
  error,
  successMessage,
  canWrite,
  onBack,
  onRetry,
  onEdit,
  onAddCourse,
  onSelectCourse,
  onToggleActive,
  onDismissSuccess,
}: ProgramDetailViewProps) {
  const [confirmToggleOpen, setConfirmToggleOpen] = useState(false);
  const [toggling, setToggling] = useState(false);

  async function handleConfirmToggle() {
    if (!program) {
      return;
    }
    setToggling(true);
    try {
      await onToggleActive(!program.is_active);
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
        <span>Về danh sách chương trình</span>
      </button>

      {loading && <LoadingState label="Đang tải chi tiết chương trình..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải chi tiết chương trình"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && program && (
        <div className="glass-content space-y-6 rounded-3xl p-6 sm:p-7">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 space-y-2">
              <Badge variant={program.is_active ? 'success' : 'neutral'}>
                {program.is_active ? 'Đang hoạt động' : 'Ngừng hoạt động'}
              </Badge>
              <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
                {program.name}
              </h2>
              <p className="text-sm text-[var(--muted-foreground)]">
                {program.description?.trim()
                  ? program.description
                  : 'Chưa có mô tả cho chương trình đào tạo này.'}
              </p>
            </div>

            {canWrite && (
              <div className="flex flex-wrap items-center gap-2 md:shrink-0">
                <Button variant="primary" onClick={onEdit}>
                  <Pencil className="h-4 w-4" />
                  <span>Sửa chương trình</span>
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setConfirmToggleOpen(true)}
                >
                  <Power className="h-4 w-4" />
                  <span>
                    {program.is_active ? 'Ngừng hoạt động' : 'Kích hoạt lại'}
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

          <div className="border-t border-[var(--border)] pt-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-lg font-extrabold tracking-[-0.02em] tabular-nums text-[var(--foreground)]">
                {program.course_count} khóa học
              </h3>

              {canWrite && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onAddCourse(program.id)}
                >
                  <Plus className="h-4 w-4" />
                  <span>Thêm khóa học</span>
                </Button>
              )}
            </div>

            {program.courses.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="Chưa có khóa học trong chương trình này"
                  description={
                    canWrite
                      ? 'Bạn có thể tạo khóa học mới thuộc chương trình này.'
                      : 'Hiện chưa có khóa học nào thuộc chương trình này.'
                  }
                  action={
                    canWrite ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onAddCourse(program.id)}
                      >
                        <Plus className="h-4 w-4" />
                        <span>Thêm khóa học</span>
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <ul className="glass-decorative mt-4 divide-y divide-[var(--border)]/70 overflow-hidden rounded-2xl">
                {program.courses.map((course) => (
                  <li key={course.id}>
                    <button
                      type="button"
                      onClick={() => onSelectCourse(course)}
                      className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors hover:bg-white/60"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[var(--foreground)]">
                            {course.name}
                          </span>
                          <Badge variant="info">{course.code}</Badge>
                          {!course.is_active && (
                            <Badge variant="neutral">Ngừng hoạt động</Badge>
                          )}
                        </div>
                        <p className="text-xs tabular-nums text-[var(--muted-foreground)]">
                          {course.level} · {formatDurationWeeks(course.duration_weeks)} ·{' '}
                          {formatVnd(course.list_price)}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <ConfirmDialog
            open={confirmToggleOpen}
            title={
              program.is_active
                ? 'Ngừng hoạt động chương trình?'
                : 'Kích hoạt lại chương trình?'
            }
            description={program.name}
            warningText={
              program.is_active
                ? 'Hệ thống giữ lại chương trình cùng các khóa học và dữ liệu hiện có (BR03). Các khóa học thuộc chương trình này sẽ không còn hiển thị trong danh sách công khai.'
                : 'Chương trình sẽ hoạt động trở lại trong danh mục đào tạo.'
            }
            confirmLabel={
              program.is_active ? 'Ngừng hoạt động' : 'Kích hoạt lại'
            }
            cancelLabel="Quay lại"
            variant={program.is_active ? 'danger' : 'primary'}
            loading={toggling}
            onConfirm={handleConfirmToggle}
            onCancel={() => setConfirmToggleOpen(false)}
          />
        </div>
      )}
    </div>
  );
}

export async function toggleProgramActiveState(
  programId: string,
  isActive: boolean
) {
  const response = await fetch(`/api/programs/${programId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_active: isActive }),
  });
  return readApiResponse(response);
}
