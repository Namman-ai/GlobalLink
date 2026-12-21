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
import type {
  StudentAgeGroupFilter,
  StudentDetail,
  StudentListItem,
} from '@/services/students.service';
import type { PaginatedResult } from '@/types/api';
import type { CashierStudent, Guardian } from '@/types/database';
import { GuardianForm } from './GuardianForm';
import { StudentDetailView } from './StudentDetailView';
import { StudentForm } from './StudentForm';
import { formatDateVi, isStudentDetail, readApiResponse } from './format';

type AgeGroupUiFilter = 'all' | StudentAgeGroupFilter;

type ActiveView =
  | { kind: 'list' }
  | { kind: 'detail'; studentId: string }
  | { kind: 'create' }
  | { kind: 'edit'; student: StudentListItem }
  | { kind: 'createGuardian'; student: StudentDetail }
  | { kind: 'editGuardian'; student: StudentDetail; guardian: Guardian };

const PAGE_SIZE = 10;

export function StudentsWorkspace() {
  const session = useDashboardSession();
  const canWrite = session.role === 'advisor';
  const isCashier = session.role === 'cashier';

  const [view, setView] = useState<ActiveView>({ kind: 'list' });
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [ageGroupFilter, setAgeGroupFilter] = useState<AgeGroupUiFilter>('all');
  const [page, setPage] = useState(1);

  const [studentsResult, setStudentsResult] = useState<
    PaginatedResult<StudentListItem> | PaginatedResult<CashierStudent> | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [studentDetail, setStudentDetail] = useState<
    StudentDetail | CashierStudent | null
  >(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [guardianActionError, setGuardianActionError] = useState<string | null>(
    null
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchStudentsData = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedSearch.trim()) {
      params.set('search', debouncedSearch.trim());
    }
    if (!isCashier && ageGroupFilter !== 'all') {
      params.set('age_group', ageGroupFilter);
    }

    const response = await fetch(`/api/students?${params.toString()}`);
    return readApiResponse<
      PaginatedResult<StudentListItem> | PaginatedResult<CashierStudent>
    >(response);
  }, [page, debouncedSearch, isCashier, ageGroupFilter]);

  const fetchStudentDetail = useCallback(async (studentId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const response = await fetch(`/api/students/${studentId}`);
      const result = await readApiResponse<StudentDetail | CashierStudent>(
        response
      );
      if (!result.ok) {
        setDetailError(result.error.message);
        return;
      }
      setStudentDetail(result.data);
    } catch {
      setDetailError('Không thể tải hồ sơ học viên.');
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
        const result = await fetchStudentsData();
        if (!active) {
          return;
        }
        if (!result.ok) {
          setError(result.error.message);
        } else {
          setStudentsResult(result.data);
        }
      })
      .catch(() => {
        if (active) {
          setError('Không thể tải danh sách học viên. Vui lòng thử lại.');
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
  }, [fetchStudentsData, reloadTick]);

  function openDetail(studentId: string, successMsg?: string) {
    setBannerMessage(successMsg ?? null);
    setBannerError(null);
    setGuardianActionError(null);
    setView({ kind: 'detail', studentId });
    void fetchStudentDetail(studentId);
  }

  async function handleToggleGuardianActive(
    guardian: Guardian,
    nextActive: boolean
  ): Promise<boolean> {
    setGuardianActionError(null);
    try {
      const response = await fetch(`/api/guardians/${guardian.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: nextActive }),
      });
      const result = await readApiResponse<Guardian>(response);
      if (!result.ok) {
        setGuardianActionError(result.error.message);
        return false;
      }
      setReloadTick((t) => t + 1);
      setBannerMessage(
        nextActive
          ? `Đã kích hoạt lại người giám hộ "${result.data.full_name}".`
          : `Đã ngừng liên hệ người giám hộ "${result.data.full_name}".`
      );
      await fetchStudentDetail(guardian.student_id);
      return true;
    } catch {
      setGuardianActionError(
        'Không thể cập nhật trạng thái người giám hộ. Vui lòng thử lại.'
      );
      return false;
    }
  }

  function resetFilters() {
    setSearch('');
    setDebouncedSearch('');
    setAgeGroupFilter('all');
    setPage(1);
  }

  if (view.kind === 'detail') {
    return (
      <StudentDetailView
        student={studentDetail}
        loading={detailLoading}
        error={detailError}
        successMessage={bannerMessage}
        guardianActionError={guardianActionError}
        canWrite={canWrite}
        isCashier={isCashier}
        onBack={() => {
          setBannerMessage(null);
          setGuardianActionError(null);
          setView({ kind: 'list' });
        }}
        onRetry={() => void fetchStudentDetail(view.studentId)}
        onEdit={() => {
          if (studentDetail && 'date_of_birth' in studentDetail) {
            setBannerMessage(null);
            setGuardianActionError(null);
            setView({ kind: 'edit', student: studentDetail });
          }
        }}
        onDismissSuccess={() => setBannerMessage(null)}
        onDismissGuardianError={() => setGuardianActionError(null)}
        onAddGuardian={() => {
          if (studentDetail && isStudentDetail(studentDetail)) {
            setBannerMessage(null);
            setGuardianActionError(null);
            setView({ kind: 'createGuardian', student: studentDetail });
          }
        }}
        onEditGuardian={(guardian) => {
          if (studentDetail && isStudentDetail(studentDetail)) {
            setBannerMessage(null);
            setGuardianActionError(null);
            setView({
              kind: 'editGuardian',
              student: studentDetail,
              guardian,
            });
          }
        }}
        onToggleGuardianActive={handleToggleGuardianActive}
      />
    );
  }

  if (
    canWrite &&
    (view.kind === 'createGuardian' || view.kind === 'editGuardian')
  ) {
    return (
      <GuardianForm
        mode={view.kind === 'createGuardian' ? 'create' : 'edit'}
        student={view.student}
        initialGuardian={view.kind === 'editGuardian' ? view.guardian : null}
        onCancel={() => openDetail(view.student.id)}
        onSaved={(_savedGuardian, message) => {
          setReloadTick((t) => t + 1);
          openDetail(view.student.id, message);
        }}
      />
    );
  }

  if ((view.kind === 'create' || view.kind === 'edit') && canWrite) {
    return (
      <StudentForm
        mode={view.kind === 'create' ? 'create' : 'edit'}
        initialStudent={view.kind === 'edit' ? view.student : null}
        onCancel={() => {
          if (view.kind === 'edit') {
            openDetail(view.student.id);
          } else {
            setView({ kind: 'list' });
          }
        }}
        onSaved={(savedStudent, message) => {
          setReloadTick((t) => t + 1);
          openDetail(savedStudent.id, message);
        }}
      />
    );
  }

  const pagination = studentsResult?.pagination;
  const hasFilter =
    debouncedSearch.trim() !== '' || (!isCashier && ageGroupFilter !== 'all');

  const cashierColumns: readonly DataTableColumn<CashierStudent>[] = [
    {
      key: 'student_code',
      header: 'Mã học viên',
      cell: (row) => (
        <span className="whitespace-nowrap font-mono text-sm font-medium text-[var(--foreground)]">
          {row.student_code}
        </span>
      ),
    },
    {
      key: 'full_name',
      header: 'Họ và tên',
      cell: (row) => (
        <button
          type="button"
          onClick={() => openDetail(row.id)}
          className="text-left font-semibold text-[var(--foreground)] transition-colors hover:text-[var(--primary)]"
        >
          {row.full_name}
        </button>
      ),
    },
    {
      key: 'phone',
      header: 'Số điện thoại',
      cell: (row) => (
        <span className="font-mono text-sm tabular-nums text-[var(--foreground)]/85">
          {row.phone?.trim() || '—'}
        </span>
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
          aria-label={`Xem thông tin học viên ${row.full_name}`}
        >
          <span>Chi tiết</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  const fullColumns: readonly DataTableColumn<StudentListItem>[] = [
    {
      key: 'student_code',
      header: 'Mã học viên',
      cell: (row) => (
        <span className="whitespace-nowrap font-mono text-sm font-medium text-[var(--foreground)]">
          {row.student_code}
        </span>
      ),
    },
    {
      key: 'full_name',
      header: 'Họ và tên',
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
            {row.is_minor
              ? `${row.age} tuổi · Dưới 18 tuổi`
              : `${row.age} tuổi`}
          </p>
        </div>
      ),
    },
    {
      key: 'date_of_birth',
      header: 'Ngày sinh',
      cell: (row) => (
        <span className="whitespace-nowrap text-sm tabular-nums text-[var(--foreground)]/85">
          {formatDateVi(row.date_of_birth)}
        </span>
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
      key: 'status',
      header: 'Giám hộ & Đăng ký',
      align: 'center',
      cell: (row) => (
        <div className="flex flex-col items-center gap-1">
          {row.needs_guardian ? (
            <Badge variant="warning">Thiếu giám hộ</Badge>
          ) : row.is_minor ? (
            <Badge variant="success">
              {row.active_guardian_count} người giám hộ
            </Badge>
          ) : (
            <Badge variant="neutral">Đủ 18 tuổi</Badge>
          )}
          <span className="text-xs tabular-nums text-[var(--muted-foreground)]">
            {row.enrollment_count} lớp đã đăng ký
          </span>
        </div>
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
          aria-label={`Xem hồ sơ học viên ${row.full_name}`}
        >
          <span>Chi tiết</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  const cashierRows = isCashier
    ? ((studentsResult?.items ?? []) as CashierStudent[])
    : [];
  const fullRows = !isCashier
    ? ((studentsResult?.items ?? []) as StudentListItem[])
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isCashier ? 'Tra cứu học viên' : 'Học viên'}
        description={
          isCashier
            ? 'Tra cứu nhanh mã học viên, họ tên và số điện thoại phục vụ lập phiếu thu và đối soát công nợ (NFR03).'
            : 'Quản lý hồ sơ học viên, theo dõi điều kiện người giám hộ cho học viên dưới 18 tuổi (BR08) và các lớp đã đăng ký.'
        }
        badge={
          isCashier ? (
            <Badge variant="info">Xem giới hạn</Badge>
          ) : !canWrite ? (
            <Badge variant="neutral">Chỉ xem</Badge>
          ) : undefined
        }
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
              <span>Thêm học viên</span>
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
            <div
              className={
                isCashier ? 'relative md:col-span-12' : 'relative md:col-span-9'
              }
            >
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <TextInput
                aria-label={
                  isCashier
                    ? 'Tìm theo mã học viên, họ tên hoặc số điện thoại'
                    : 'Tìm theo mã học viên, họ tên, số điện thoại hoặc email'
                }
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={
                  isCashier
                    ? 'Tìm theo mã học viên, họ tên hoặc số điện thoại...'
                    : 'Tìm theo mã học viên, họ tên, số điện thoại hoặc email...'
                }
                className="pl-10"
              />
            </div>

            {!isCashier && (
              <div className="md:col-span-3">
                <SelectInput
                  aria-label="Lọc theo nhóm tuổi"
                  value={ageGroupFilter}
                  onChange={(event) => {
                    setAgeGroupFilter(event.target.value as AgeGroupUiFilter);
                    setPage(1);
                  }}
                >
                  <option value="all">Mọi nhóm tuổi</option>
                  <option value="minor">Dưới 18 tuổi (BR08)</option>
                  <option value="adult">Từ 18 tuổi trở lên</option>
                </SelectInput>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-[var(--muted-foreground)]">
          <p className="font-semibold tabular-nums">
            {pagination ? `${pagination.total} học viên` : ''}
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

        {isCashier ? (
          <DataTable
            columns={cashierColumns}
            data={cashierRows}
            rowKey={(row) => row.id}
            loading={loading}
            error={error}
            onRetry={() => setReloadTick((t) => t + 1)}
            caption="Danh sách tra cứu học viên cho thu ngân"
            emptyTitle={
              hasFilter
                ? 'Không tìm thấy học viên phù hợp'
                : 'Chưa có hồ sơ học viên'
            }
            emptyDescription={
              hasFilter
                ? 'Thử thay đổi từ khóa tìm kiếm theo mã học viên, họ tên hoặc số điện thoại.'
                : 'Hiện chưa có dữ liệu học viên trong hệ thống.'
            }
            emptyAction={
              hasFilter ? (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Xóa bộ lọc
                </Button>
              ) : undefined
            }
          />
        ) : (
          <DataTable
            columns={fullColumns}
            data={fullRows}
            rowKey={(row) => row.id}
            loading={loading}
            error={error}
            onRetry={() => setReloadTick((t) => t + 1)}
            caption="Danh sách hồ sơ học viên"
            minWidthClassName="min-w-[780px]"
            emptyTitle={
              hasFilter
                ? 'Không tìm thấy học viên phù hợp'
                : 'Chưa có hồ sơ học viên'
            }
            emptyDescription={
              hasFilter
                ? 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc nhóm tuổi.'
                : canWrite
                  ? 'Bắt đầu bằng cách tạo hồ sơ học viên đầu tiên.'
                  : 'Hiện chưa có hồ sơ học viên nào trong hệ thống.'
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
                  <span>Thêm học viên</span>
                </Button>
              ) : undefined
            }
          />
        )}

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
