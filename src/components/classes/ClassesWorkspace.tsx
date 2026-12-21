'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Plus, RotateCcw, Search } from 'lucide-react';
import { useDashboardSession } from '@/components/layout/DashboardShell';
import {
  AlertBanner,
  Badge,
  Button,
  DataTable,
  PageHeader,
  SelectInput,
  TextInput,
  type DataTableColumn,
} from '@/components/ui';
import type { CourseListItem } from '@/services/catalog.service';
import type { ClassDetail, ClassListItem } from '@/services/classes.service';
import type { PaginatedResult } from '@/types/api';
import type { ClassStatus } from '@/types/database';
import {
  ClassDetailView,
  postClassStatusTransition,
} from './ClassDetailView';
import { ClassForm } from './ClassForm';
import {
  CLASS_STATUS_BADGE_VARIANTS,
  CLASS_STATUS_LABELS,
  formatDateVi,
  readApiResponse,
} from './format';

type StatusFilter = 'all' | ClassStatus;

type ActiveView =
  | { kind: 'list' }
  | { kind: 'detail'; classId: string }
  | { kind: 'create' }
  | { kind: 'edit'; classDetail: ClassDetail };

const PAGE_SIZE = 10;

export function ClassesWorkspace() {
  const session = useDashboardSession();
  const canWrite = session.role === 'academic';
  const canEnroll = session.role === 'advisor';

  const [view, setView] = useState<ActiveView>({ kind: 'list' });
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  const [courseOptions, setCourseOptions] = useState<
    Array<{ id: string; code: string; name: string }>
  >([]);

  const [classesResult, setClassesResult] =
    useState<PaginatedResult<ClassListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [classDetail, setClassDetail] = useState<ClassDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    fetch('/api/courses?page=1&pageSize=100')
      .then((res) => readApiResponse<PaginatedResult<CourseListItem>>(res))
      .then((result) => {
        if (active && result.ok) {
          setCourseOptions(
            result.data.items.map((item) => ({
              id: item.id,
              code: item.code,
              name: item.name,
            }))
          );
        }
      })
      .catch(() => {
        // Bộ lọc khóa học là tùy chọn; không làm gián đoạn tải danh sách lớp
      });

    return () => {
      active = false;
    };
  }, []);

  const fetchClassesData = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedSearch.trim()) {
      params.set('search', debouncedSearch.trim());
    }
    if (courseFilter !== 'all') {
      params.set('course_id', courseFilter);
    }
    if (statusFilter !== 'all') {
      params.set('status', statusFilter);
    }

    const response = await fetch(`/api/classes?${params.toString()}`);
    return readApiResponse<PaginatedResult<ClassListItem>>(response);
  }, [page, debouncedSearch, courseFilter, statusFilter]);

  const fetchClassDetail = useCallback(async (classId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const response = await fetch(`/api/classes/${classId}`);
      const result = await readApiResponse<ClassDetail>(response);
      if (!result.ok) {
        setDetailError(result.error.message);
        return;
      }
      setClassDetail(result.data);
    } catch {
      setDetailError('Không thể tải chi tiết lớp học.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(async () => {
        if (!active) {
          return;
        }
        setLoading(true);
        setError(null);
        const result = await fetchClassesData();
        if (!active) {
          return;
        }
        if (!result.ok) {
          setError(result.error.message);
        } else {
          setClassesResult(result.data);
        }
      })
      .catch(() => {
        if (active) {
          setError('Không thể tải danh sách lớp học. Vui lòng thử lại.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [fetchClassesData, reloadTick]);

  function openDetail(classId: string, successMsg?: string) {
    setBannerMessage(successMsg ?? null);
    setBannerError(null);
    setView({ kind: 'detail', classId });
    void fetchClassDetail(classId);
  }

  function resetFilters() {
    setSearch('');
    setDebouncedSearch('');
    setCourseFilter('all');
    setStatusFilter('all');
    setPage(1);
  }

  if (view.kind === 'detail') {
    return (
      <ClassDetailView
        classDetail={classDetail}
        loading={detailLoading}
        error={detailError}
        successMessage={bannerMessage}
        canWrite={canWrite}
        canEnroll={canEnroll}
        onBack={() => {
          setBannerMessage(null);
          setView({ kind: 'list' });
        }}
        onRetry={() => void fetchClassDetail(view.classId)}
        onEdit={() => {
          if (classDetail) {
            setBannerMessage(null);
            setView({ kind: 'edit', classDetail });
          }
        }}
        onTransitionStatus={async (targetStatus) => {
          const result = await postClassStatusTransition(
            view.classId,
            targetStatus
          );
          if (!result.ok) {
            setDetailError(result.error.message);
            return;
          }
          setClassDetail(result.data);
          setReloadTick((t) => t + 1);
          setBannerMessage(
            `Đã chuyển lớp ${result.data.code} sang trạng thái "${CLASS_STATUS_LABELS[result.data.status]}".`
          );
        }}
        onDismissSuccess={() => setBannerMessage(null)}
      />
    );
  }

  if (view.kind === 'create' || view.kind === 'edit') {
    return (
      <ClassForm
        mode={view.kind === 'create' ? 'create' : 'edit'}
        initialClass={view.kind === 'edit' ? view.classDetail : null}
        onCancel={() => {
          if (view.kind === 'edit') {
            openDetail(view.classDetail.id);
          } else {
            setView({ kind: 'list' });
          }
        }}
        onSaved={(savedClass, message) => {
          setClassDetail(savedClass);
          setReloadTick((t) => t + 1);
          setBannerMessage(message);
          setBannerError(null);
          setDetailError(null);
          setDetailLoading(false);
          setView({ kind: 'detail', classId: savedClass.id });
        }}
      />
    );
  }

  const classes = classesResult?.items ?? [];
  const pagination = classesResult?.pagination;
  const hasFilter =
    debouncedSearch.trim() !== '' ||
    courseFilter !== 'all' ||
    statusFilter !== 'all';

  const columns: readonly DataTableColumn<ClassListItem>[] = [
    {
      key: 'code',
      header: 'Lớp / Khóa học',
      cell: (row) => (
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => openDetail(row.id)}
            className="text-left font-semibold text-[var(--foreground)] transition-colors hover:text-[var(--primary)]"
          >
            {row.code}
          </button>
          <p className="text-xs text-[var(--muted-foreground)]">
            {row.course_name || row.course_code}
          </p>
        </div>
      ),
    },
    {
      key: 'teacher',
      header: 'Giáo viên',
      cell: (row) => (
        <span
          className={
            row.teacher_name
              ? 'text-sm text-[var(--foreground)]'
              : 'text-sm font-semibold text-[var(--warning-text)]'
          }
        >
          {row.teacher_name ?? 'Chưa phân công'}
        </span>
      ),
    },
    {
      key: 'start_date',
      header: 'Khai giảng',
      cell: (row) => (
        <span className="whitespace-nowrap text-sm tabular-nums text-[var(--foreground)]/85">
          {formatDateVi(row.start_date)}
        </span>
      ),
    },
    {
      key: 'schedule',
      header: 'Lịch học',
      cell: (row) => (
        <span className="text-sm text-[var(--muted-foreground)]">
          {row.schedule_text?.trim() || 'Chưa cập nhật'}
        </span>
      ),
    },
    {
      key: 'seats',
      header: 'Sĩ số',
      align: 'center',
      cell: (row) => (
        <div className="space-y-0.5">
          <p className="font-semibold tabular-nums text-[var(--foreground)]">
            {row.enrolled_count}/{row.max_students}
          </p>
          {row.status === 'enrolling' && (
            <p
              className={`text-xs font-semibold tabular-nums ${
                row.is_full ? 'text-[var(--warning-text)]' : 'text-[var(--success)]'
              }`}
            >
              {row.is_full ? 'Hết chỗ' : `Còn ${row.remaining_seats} chỗ`}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      cell: (row) => (
        <Badge variant={CLASS_STATUS_BADGE_VARIANTS[row.status]}>
          {CLASS_STATUS_LABELS[row.status]}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: <span className="sr-only">Chi tiết</span>,
      align: 'right',
      cell: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openDetail(row.id)}
          aria-label={`Xem chi tiết lớp ${row.code}`}
        >
          <span>Chi tiết</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lớp học"
        description="Mở lớp theo khóa học, phân công giáo viên phụ trách, theo dõi sĩ số và chuyển trạng thái tuyển sinh."
        badge={!canWrite ? <Badge variant="neutral">Chỉ xem</Badge> : undefined}
        actions={
          canWrite ? (
            <Button
              variant="primary"
              onClick={() => {
                setBannerMessage(null);
                setBannerError(null);
                setView({ kind: 'create' });
              }}
            >
              <Plus className="h-4 w-4" />
              <span>Tạo lớp</span>
            </Button>
          ) : undefined
        }
      />

      {bannerError && (
        <AlertBanner
          variant="error"
          message={bannerError}
          onDismiss={() => setBannerError(null)}
        />
      )}

      {bannerMessage && (
        <AlertBanner
          variant="success"
          message={bannerMessage}
          onDismiss={() => setBannerMessage(null)}
        />
      )}

      <div className="space-y-4">
        <div className="glass-decorative rounded-2xl p-3.5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-6">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <TextInput
                aria-label="Tìm theo mã lớp hoặc khóa học"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm theo mã lớp hoặc khóa học..."
                className="pl-10"
              />
            </div>

            <div className="md:col-span-3">
              <SelectInput
                aria-label="Lọc theo khóa học"
                value={courseFilter}
                onChange={(event) => {
                  setCourseFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Tất cả khóa học</option>
                {courseOptions.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code} · {course.name}
                  </option>
                ))}
              </SelectInput>
            </div>

            <div className="md:col-span-3">
              <SelectInput
                aria-label="Lọc theo trạng thái lớp"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as StatusFilter);
                  setPage(1);
                }}
              >
                <option value="all">Mọi trạng thái</option>
                <option value="preparing">Chuẩn bị</option>
                <option value="enrolling">Đang tuyển sinh</option>
                <option value="in_progress">Đang học</option>
                <option value="completed">Đã kết thúc</option>
                <option value="cancelled">Đã hủy</option>
              </SelectInput>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-[var(--muted-foreground)]">
          <p className="font-semibold tabular-nums">
            {pagination ? `${pagination.total} lớp học` : ''}
          </p>
          {hasFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Xóa bộ lọc</span>
            </button>
          )}
        </div>

        <DataTable
          columns={columns}
          data={classes}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={() => setReloadTick((t) => t + 1)}
          caption="Danh sách lớp học"
          minWidthClassName="min-w-[780px]"
          emptyTitle={
            hasFilter ? 'Không tìm thấy lớp học phù hợp' : 'Chưa có lớp học'
          }
          emptyDescription={
            hasFilter
              ? 'Thử thay đổi từ khóa tìm kiếm, khóa học hoặc trạng thái lớp.'
              : canWrite
                ? 'Bắt đầu bằng cách tạo lớp học đầu tiên thuộc một khóa học đang hoạt động.'
                : 'Hiện chưa có lớp học nào được mở.'
          }
          emptyAction={
            hasFilter ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Xóa bộ lọc
              </Button>
            ) : canWrite ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setView({ kind: 'create' })}
              >
                <Plus className="h-4 w-4" />
                <span>Tạo lớp</span>
              </Button>
            ) : undefined
          }
        />

        {pagination && pagination.totalPages > 1 && (
          <div className="glass-decorative flex items-center justify-between rounded-2xl px-4 py-3 text-sm">
            <span className="font-medium tabular-nums text-[var(--muted-foreground)]">
              Trang {pagination.page} / {pagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={pagination.page <= 1 || loading}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Trước
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() => setPage((prev) => prev + 1)}
              >
                Sau
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
