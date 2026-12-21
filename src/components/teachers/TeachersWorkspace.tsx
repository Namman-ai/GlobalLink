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
import type { PaginatedResult } from '@/types/api';
import type {
  TeacherDetail,
  TeacherListItem,
} from '@/services/teachers.service';
import {
  TeacherDetailView,
  toggleTeacherActiveState,
} from './TeacherDetailView';
import { TeacherForm } from './TeacherForm';
import { readApiResponse } from './format';

type StatusFilter = 'all' | 'active' | 'inactive';

type ActiveView =
  | { kind: 'list' }
  | { kind: 'detail'; teacherId: string }
  | { kind: 'create' }
  | { kind: 'edit'; teacher: TeacherListItem };

const PAGE_SIZE = 10;

export function TeachersWorkspace() {
  const session = useDashboardSession();
  const canWrite = session.role === 'academic';

  const [view, setView] = useState<ActiveView>({ kind: 'list' });
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  const [teachersResult, setTeachersResult] =
    useState<PaginatedResult<TeacherListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [teacherDetail, setTeacherDetail] = useState<TeacherDetail | null>(
    null
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchTeachersData = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedSearch.trim()) {
      params.set('search', debouncedSearch.trim());
    }
    if (statusFilter !== 'all') {
      params.set('is_active', statusFilter === 'active' ? 'true' : 'false');
    }

    const response = await fetch(`/api/teachers?${params.toString()}`);
    return readApiResponse<PaginatedResult<TeacherListItem>>(response);
  }, [page, debouncedSearch, statusFilter]);

  const fetchTeacherDetail = useCallback(async (teacherId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const response = await fetch(`/api/teachers/${teacherId}`);
      const result = await readApiResponse<TeacherDetail>(response);
      if (!result.ok) {
        setDetailError(result.error.message);
        return;
      }
      setTeacherDetail(result.data);
    } catch {
      setDetailError('Không thể tải chi tiết giáo viên.');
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
        const result = await fetchTeachersData();
        if (!active) {
          return;
        }
        if (!result.ok) {
          setError(result.error.message);
        } else {
          setTeachersResult(result.data);
        }
      })
      .catch(() => {
        if (active) {
          setError('Không thể tải danh sách giáo viên. Vui lòng thử lại.');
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
  }, [fetchTeachersData, reloadTick]);

  function openDetail(teacherId: string, successMsg?: string) {
    setBannerMessage(successMsg ?? null);
    setBannerError(null);
    setView({ kind: 'detail', teacherId });
    void fetchTeacherDetail(teacherId);
  }

  function resetFilters() {
    setSearch('');
    setDebouncedSearch('');
    setStatusFilter('all');
    setPage(1);
  }

  if (view.kind === 'detail') {
    return (
      <TeacherDetailView
        teacher={teacherDetail}
        loading={detailLoading}
        error={detailError}
        successMessage={bannerMessage}
        canWrite={canWrite}
        onBack={() => {
          setBannerMessage(null);
          setView({ kind: 'list' });
        }}
        onRetry={() => void fetchTeacherDetail(view.teacherId)}
        onEdit={() => {
          if (teacherDetail) {
            setBannerMessage(null);
            setView({ kind: 'edit', teacher: teacherDetail });
          }
        }}
        onToggleActive={async (nextActive) => {
          const res = await toggleTeacherActiveState(
            view.teacherId,
            nextActive
          );
          if (!res.ok) {
            setDetailError(res.error.message);
            return;
          }
          const msg = nextActive
            ? 'Đã cập nhật giáo viên sang trạng thái Đang làm việc.'
            : 'Đã đánh dấu giáo viên ở trạng thái Đã nghỉ.';
          await fetchTeacherDetail(view.teacherId);
          setReloadTick((t) => t + 1);
          setBannerMessage(msg);
        }}
        onDismissSuccess={() => setBannerMessage(null)}
      />
    );
  }

  if (view.kind === 'create' || view.kind === 'edit') {
    return (
      <TeacherForm
        mode={view.kind === 'create' ? 'create' : 'edit'}
        initialTeacher={view.kind === 'edit' ? view.teacher : null}
        onCancel={() => {
          if (view.kind === 'edit') {
            openDetail(view.teacher.id);
          } else {
            setView({ kind: 'list' });
          }
        }}
        onSaved={(savedTeacher, message) => {
          setReloadTick((t) => t + 1);
          openDetail(savedTeacher.id, message);
        }}
      />
    );
  }

  const teachers = teachersResult?.items ?? [];
  const pagination = teachersResult?.pagination;
  const hasFilter = debouncedSearch.trim() !== '' || statusFilter !== 'all';

  const columns: readonly DataTableColumn<TeacherListItem>[] = [
    {
      key: 'full_name',
      header: 'Giáo viên',
      cell: (row) => (
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => openDetail(row.id)}
            className="text-left font-semibold text-[var(--foreground)] transition-colors hover:text-[var(--primary)]"
          >
            {row.full_name}
          </button>
          <p className="text-xs text-[var(--muted-foreground)]">
            {row.expertise?.trim() || 'Chưa cập nhật chuyên môn'}
          </p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Liên hệ',
      cell: (row) => (
        <div className="space-y-0.5">
          <p className="font-mono text-sm tabular-nums text-[var(--foreground)]">
            {row.phone?.trim() || '—'}
          </p>
          <p className="text-xs text-[var(--muted-foreground)]">
            {row.email?.trim() || 'Chưa có email'}
          </p>
        </div>
      ),
    },
    {
      key: 'classes',
      header: 'Lớp phụ trách',
      align: 'center',
      cell: (row) => (
        <div className="space-y-0.5">
          <p className="font-medium tabular-nums text-[var(--foreground)]">
            {row.active_class_count} lớp đang mở
          </p>
          {row.total_class_count > row.active_class_count && (
            <p className="text-xs tabular-nums text-[var(--muted-foreground)]">
              Tổng {row.total_class_count} lớp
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
        <Badge variant={row.is_active ? 'success' : 'neutral'}>
          {row.is_active ? 'Đang làm việc' : 'Đã nghỉ'}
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
          aria-label={`Xem chi tiết giáo viên ${row.full_name}`}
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
        title="Giáo viên"
        description="Danh mục giáo viên, chuyên môn giảng dạy và các lớp đang phụ trách (không dùng để đăng nhập)."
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
              <span>Thêm giáo viên</span>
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
            <div className="relative md:col-span-9">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <TextInput
                aria-label="Tìm theo tên, chuyên môn, số điện thoại hoặc email"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm theo tên, chuyên môn, số điện thoại hoặc email..."
                className="pl-10"
              />
            </div>

            <div className="md:col-span-3">
              <SelectInput
                aria-label="Lọc theo trạng thái làm việc"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as StatusFilter);
                  setPage(1);
                }}
              >
                <option value="all">Mọi trạng thái</option>
                <option value="active">Đang làm việc</option>
                <option value="inactive">Đã nghỉ</option>
              </SelectInput>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-[var(--muted-foreground)]">
          <p className="font-semibold tabular-nums">
            {pagination ? `${pagination.total} giáo viên` : ''}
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
          data={teachers}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={() => setReloadTick((t) => t + 1)}
          caption="Danh sách giáo viên"
          emptyTitle={
            hasFilter
              ? 'Không tìm thấy giáo viên phù hợp'
              : 'Chưa có giáo viên'
          }
          emptyDescription={
            hasFilter
              ? 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái làm việc.'
              : canWrite
                ? 'Bắt đầu bằng cách thêm giáo viên đầu tiên vào danh mục.'
                : 'Hiện chưa có giáo viên nào trong danh mục.'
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
                <span>Thêm giáo viên</span>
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
