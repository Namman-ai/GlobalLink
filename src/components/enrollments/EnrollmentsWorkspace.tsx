'use client';

import Link from 'next/link';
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
import type { ClassListItem } from '@/services/classes.service';
import type {
  EnrollmentDetail,
  EnrollmentListItem,
} from '@/services/enrollments.service';
import type { PaginatedResult } from '@/types/api';
import { EnrollmentDetailView } from './EnrollmentDetailView';
import {
  CLASS_STATUS_BADGE_VARIANTS,
  CLASS_STATUS_LABELS,
  formatDateVi,
  formatEnrollmentCode,
  formatVnd,
  readApiResponse,
} from './format';

export interface EnrollmentsWorkspaceProps {
  initialEnrollmentId?: string;
  initialStudentId?: string;
  initialClassId?: string;
}

type ActiveView =
  | { kind: 'list' }
  | { kind: 'detail'; enrollmentId: string };

const PAGE_SIZE = 10;

export function EnrollmentsWorkspace({
  initialEnrollmentId,
  initialStudentId,
  initialClassId,
}: EnrollmentsWorkspaceProps) {
  const session = useDashboardSession();
  const isAdvisor = session.role === 'advisor';
  const isAcademic = session.role === 'academic';
  const isCashier = session.role === 'cashier';

  const [view, setView] = useState<ActiveView>(
    initialEnrollmentId
      ? { kind: 'detail', enrollmentId: initialEnrollmentId }
      : { kind: 'list' }
  );

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [studentFilter, setStudentFilter] = useState<string>(
    initialStudentId ?? ''
  );
  const [classFilter, setClassFilter] = useState<string>(
    initialClassId ?? 'all'
  );
  const [page, setPage] = useState(1);

  const [classOptions, setClassOptions] = useState<
    Array<{ id: string; code: string; course_name: string }>
  >([]);

  const [result, setResult] =
    useState<PaginatedResult<EnrollmentListItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [detail, setDetail] = useState<EnrollmentDetail | null>(null);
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
    if (isCashier) {
      return;
    }

    let active = true;
    fetch('/api/classes?page=1&pageSize=100')
      .then((res) => readApiResponse<PaginatedResult<ClassListItem>>(res))
      .then((res) => {
        if (active && res.ok) {
          setClassOptions(
            res.data.items.map((item) => ({
              id: item.id,
              code: item.code,
              course_name: item.course_name,
            }))
          );
        }
      })
      .catch(() => {
        // Bộ lọc lớp học là tùy chọn; không làm gián đoạn tải danh sách đăng ký
      });

    return () => {
      active = false;
    };
  }, [isCashier]);

  const fetchEnrollments = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedSearch.trim()) {
      params.set('search', debouncedSearch.trim());
    }
    if (studentFilter) {
      params.set('student_id', studentFilter);
    }
    if (classFilter !== 'all') {
      params.set('class_id', classFilter);
    }

    const response = await fetch(`/api/enrollments?${params.toString()}`);
    return readApiResponse<PaginatedResult<EnrollmentListItem>>(response);
  }, [page, debouncedSearch, studentFilter, classFilter]);

  const fetchEnrollmentDetail = useCallback(async (enrollmentId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const response = await fetch(`/api/enrollments/${enrollmentId}`);
      const res = await readApiResponse<EnrollmentDetail>(response);
      if (!res.ok) {
        setDetailError(res.error.message);
        return;
      }
      setDetail(res.data);
    } catch {
      setDetailError('Không thể tải chi tiết đăng ký. Vui lòng thử lại.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialEnrollmentId) {
      void Promise.resolve().then(() =>
        fetchEnrollmentDetail(initialEnrollmentId)
      );
    }
  }, [initialEnrollmentId, fetchEnrollmentDetail]);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(async () => {
        if (!active) {
          return;
        }
        setLoading(true);
        setError(null);
        const res = await fetchEnrollments();
        if (!active) {
          return;
        }
        if (!res.ok) {
          setError(res.error.message);
        } else {
          setResult(res.data);
        }
      })
      .catch(() => {
        if (active) {
          setError('Không thể tải danh sách đăng ký. Vui lòng thử lại.');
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
  }, [fetchEnrollments, reloadTick]);

  function openDetail(enrollmentId: string) {
    setView({ kind: 'detail', enrollmentId });
    void fetchEnrollmentDetail(enrollmentId);
  }

  function handleResetFilters() {
    setSearch('');
    setDebouncedSearch('');
    setStudentFilter('');
    setClassFilter('all');
    setPage(1);
    setReloadTick((t) => t + 1);
  }

  if (view.kind === 'detail') {
    return (
      <EnrollmentDetailView
        detail={detail}
        role={session.role}
        loading={detailLoading}
        error={detailError}
        onBack={() => setView({ kind: 'list' })}
        onRetry={() => void fetchEnrollmentDetail(view.enrollmentId)}
      />
    );
  }

  const rows = result?.items ?? [];
  const pagination = result?.pagination;
  const hasFilters =
    Boolean(debouncedSearch.trim()) ||
    Boolean(studentFilter) ||
    classFilter !== 'all';

  const advisorColumns: DataTableColumn<EnrollmentListItem>[] = [
    {
      key: 'code',
      header: 'Mã ĐK',
      cell: (row) => (
        <div>
          <span className="whitespace-nowrap font-mono text-xs font-semibold text-[var(--primary)]">
            {formatEnrollmentCode(row.id)}
          </span>
          <span className="mt-0.5 block text-xs tabular-nums text-[var(--muted-foreground)]">
            {formatDateVi(row.created_at)}
          </span>
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Học viên',
      cell: (row) => (
        <div>
          <p className="font-semibold text-[var(--foreground)]">
            {row.student_code} · {row.student_name}
          </p>
          <p className="text-xs text-[var(--muted-foreground)]">
            {row.student_age !== null ? `${row.student_age} tuổi` : ''}
            {row.student_age !== null && row.student_phone ? ' · ' : ''}
            {row.student_phone ?? ''}
          </p>
        </div>
      ),
    },
    {
      key: 'class',
      header: 'Lớp học',
      cell: (row) => (
        <div>
          <p className="font-semibold text-[var(--foreground)]">
            {row.class_code} · {row.course_name}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {row.class_status && (
              <Badge variant={CLASS_STATUS_BADGE_VARIANTS[row.class_status]}>
                {CLASS_STATUS_LABELS[row.class_status]}
              </Badge>
            )}
            {row.start_date && (
              <span className="text-xs tabular-nums text-[var(--muted-foreground)]">
                KG {formatDateVi(row.start_date)}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'amount_due',
      header: 'Phải thu',
      align: 'right',
      cell: (row) => (
        <div>
          <p className="whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
            {formatVnd(row.amount_due)}
          </p>
          {row.discount_percent > 0 && (
            <p className="text-xs tabular-nums text-[var(--muted-foreground)]">
              Giảm {row.discount_percent}%
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'balance',
      header: 'Còn nợ',
      align: 'right',
      cell: (row) => {
        const balance = row.balance ?? row.amount_due;
        return (
          <Badge variant={balance > 0 ? 'warning' : 'success'}>
            {balance > 0 ? formatVnd(balance) : 'Đã đủ'}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openDetail(row.id)}
          aria-label={`Xem đăng ký ${formatEnrollmentCode(row.id)}`}
        >
          <span>Chi tiết</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  const academicColumns: DataTableColumn<EnrollmentListItem>[] = [
    {
      key: 'code',
      header: 'Mã ĐK',
      cell: (row) => (
        <div>
          <span className="whitespace-nowrap font-mono text-xs font-semibold text-[var(--primary)]">
            {formatEnrollmentCode(row.id)}
          </span>
          <span className="mt-0.5 block text-xs tabular-nums text-[var(--muted-foreground)]">
            {formatDateVi(row.created_at)}
          </span>
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Học viên',
      cell: (row) => (
        <div>
          <p className="font-semibold text-[var(--foreground)]">
            {row.student_code} · {row.student_name}
          </p>
          <p className="text-xs text-[var(--muted-foreground)]">
            {row.student_date_of_birth
              ? `Sinh ${formatDateVi(row.student_date_of_birth)}`
              : ''}
            {row.student_age !== null ? ` · ${row.student_age} tuổi` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'class',
      header: 'Lớp học',
      cell: (row) => (
        <div>
          <p className="font-semibold text-[var(--foreground)]">
            {row.class_code} · {row.course_name}
          </p>
          <p className="text-xs text-[var(--muted-foreground)]">
            {row.start_date ? `Khai giảng ${formatDateVi(row.start_date)}` : ''}
            {row.schedule_text ? ` · ${row.schedule_text}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái lớp',
      cell: (row) =>
        row.class_status ? (
          <Badge variant={CLASS_STATUS_BADGE_VARIANTS[row.class_status]}>
            {CLASS_STATUS_LABELS[row.class_status]}
          </Badge>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openDetail(row.id)}
          aria-label={`Xem đăng ký ${formatEnrollmentCode(row.id)}`}
        >
          <span>Chi tiết</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  const cashierColumns: DataTableColumn<EnrollmentListItem>[] = [
    {
      key: 'code',
      header: 'Mã ĐK',
      cell: (row) => (
        <div>
          <span className="whitespace-nowrap font-mono text-xs font-semibold text-[var(--primary)]">
            {formatEnrollmentCode(row.id)}
          </span>
          <span className="mt-0.5 block text-xs tabular-nums text-[var(--muted-foreground)]">
            {formatDateVi(row.created_at)}
          </span>
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Học viên',
      cell: (row) => (
        <div>
          <p className="font-semibold text-[var(--foreground)]">
            {row.student_code} · {row.student_name}
          </p>
          <p className="font-mono text-xs tabular-nums text-[var(--muted-foreground)]">
            {row.student_phone?.trim() || 'Chưa có SĐT'}
          </p>
        </div>
      ),
    },
    {
      key: 'class',
      header: 'Lớp / Khóa học',
      cell: (row) => (
        <div>
          <p className="whitespace-nowrap font-semibold text-[var(--foreground)]">{row.class_code}</p>
          <p className="text-xs text-[var(--muted-foreground)]">{row.course_name}</p>
        </div>
      ),
    },
    {
      key: 'amount_due',
      header: 'Phải thu',
      align: 'right',
      cell: (row) => (
        <span className="whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
          {formatVnd(row.amount_due)}
        </span>
      ),
    },
    {
      key: 'total_paid',
      header: 'Đã thu',
      align: 'right',
      cell: (row) => (
        <span className="whitespace-nowrap font-semibold tabular-nums text-[var(--success)]">
          {formatVnd(row.total_paid ?? 0)}
        </span>
      ),
    },
    {
      key: 'balance',
      header: 'Còn nợ',
      align: 'right',
      cell: (row) => {
        const balance = row.balance ?? row.amount_due;
        return (
          <Badge variant={balance > 0 ? 'warning' : 'success'}>
            {balance > 0 ? formatVnd(balance) : 'Đã đủ'}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => openDetail(row.id)}
          aria-label={`Xem đăng ký ${formatEnrollmentCode(row.id)}`}
        >
          <span>Chi tiết</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      ),
    },
  ];

  const columns = isCashier
    ? cashierColumns
    : isAcademic
      ? academicColumns
      : advisorColumns;

  return (
    <div className="space-y-5">
      <PageHeader
        title={isAdvisor ? 'Danh sách đăng ký lớp' : 'Đăng ký lớp (chỉ xem)'}
        description={
          isCashier
            ? 'Tra cứu lượt đăng ký, khoản phải thu và số còn nợ để lập phiếu thu.'
            : isAcademic
              ? 'Theo dõi danh sách học viên đã ghi danh vào từng lớp học.'
              : 'Quản lý lượt ghi danh học viên vào lớp học và đối chiếu học phí áp dụng.'
        }
        badge={
          pagination ? (
            <Badge variant="neutral">{pagination.total} lượt</Badge>
          ) : undefined
        }
        actions={
          isAdvisor ? (
            <Link
              href="/enrollments/new"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-5 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)]"
            >
              <Plus className="h-4 w-4" />
              <span>Đăng ký lớp mới</span>
            </Link>
          ) : undefined
        }
      />

      {isCashier && (
        <AlertBanner
          variant="info"
          title="Phạm vi dữ liệu Thu ngân (NFR03)"
          message="Hiển thị mã đăng ký, thông tin học viên giới hạn (mã, họ tên, điện thoại), lớp học và số liệu phải thu / đã thu / còn nợ."
        />
      )}

      {isAcademic && (
        <AlertBanner
          variant="info"
          title="Chế độ chỉ xem (Học vụ)"
          message="Bạn có thể xem danh sách học viên đăng ký theo lớp. Thao tác tạo đăng ký mới thuộc quyền Nhân viên tư vấn."
        />
      )}

      <div className="glass-decorative flex flex-col gap-3 rounded-2xl p-3.5 md:flex-row md:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <TextInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm theo mã/tên học viên, mã lớp hoặc tên khóa học..."
            className="pl-10"
            aria-label="Tìm kiếm đăng ký lớp"
          />
        </div>

        {!isCashier && (
          <div className="w-full md:w-64">
            <SelectInput
              value={classFilter}
              onChange={(event) => {
                setClassFilter(event.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo lớp học"
            >
              <option value="all">Tất cả lớp học</option>
              {classOptions.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.code} · {cls.course_name}
                </option>
              ))}
            </SelectInput>
          </div>
        )}

        {hasFilters && (
          <Button
            variant="secondary"
            onClick={handleResetFilters}
            className="shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Đặt lại</span>
          </Button>
        )}
      </div>

      {studentFilter && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#1f3a68]/20 bg-[#1f3a68]/10 px-4 py-2.5 text-sm text-[var(--primary)]">
          <span>
            Đang lọc danh sách đăng ký theo hồ sơ học viên đã chọn.
          </span>
          <button
            type="button"
            onClick={() => {
              setStudentFilter('');
              setPage(1);
            }}
            className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
          >
            Bỏ lọc học viên
          </button>
        </div>
      )}

      <DataTable
        columns={columns}
        data={rows}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        onRetry={() => setReloadTick((t) => t + 1)}
        caption="Danh sách lượt đăng ký lớp học"
        minWidthClassName="min-w-[800px]"
        emptyTitle={
          hasFilters ? 'Không tìm thấy đăng ký phù hợp' : 'Chưa có lượt đăng ký'
        }
        emptyDescription={
          hasFilters
            ? 'Thử thay đổi từ khóa tìm kiếm hoặc bỏ bộ lọc hiện tại.'
            : isAdvisor
              ? 'Bắt đầu ghi danh học viên vào lớp đang tuyển sinh.'
              : 'Chưa có lượt đăng ký lớp nào trong hệ thống.'
        }
        emptyAction={
          hasFilters ? (
            <Button variant="secondary" size="sm" onClick={handleResetFilters}>
              Đặt lại bộ lọc
            </Button>
          ) : isAdvisor ? (
            <Link
              href="/enrollments/new"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[var(--primary)] px-4 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] hover:bg-[var(--primary-hover)]"
            >
              <Plus className="h-4 w-4" />
              <span>Đăng ký lớp mới</span>
            </Link>
          ) : undefined
        }
      />

      {pagination && pagination.totalPages > 1 && (
        <div className="glass-decorative flex flex-col items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm sm:flex-row">
          <span className="tabular-nums text-[var(--muted-foreground)]">
            <span className="font-semibold text-[var(--foreground)]">Trang {pagination.page}</span> /{' '}
            <strong className="text-[var(--foreground)]">{pagination.totalPages}</strong> · Tổng{' '}
            <strong className="text-[var(--foreground)]">{pagination.total}</strong> lượt đăng ký
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Trước
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
            >
              Sau
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
