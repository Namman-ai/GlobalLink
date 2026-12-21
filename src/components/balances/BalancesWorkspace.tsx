'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ChevronRight,
  Download,
  Eye,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useDashboardSession } from '@/components/layout/DashboardShell';
import {
  AlertBanner,
  Badge,
  Button,
  EmptyState,
  PageHeader,
  SelectInput,
  TableScrollContainer,
  TableSkeleton,
  TextInput,
} from '@/components/ui';
import type {
  BalanceEnrollmentDetail,
  BalanceEnrollmentItem,
  BalanceSortBy,
  BalanceStatusFilter,
  BalanceViewMode,
  ListBalancesResult,
  StudentBalanceSummary,
} from '@/services/balances.service';
import type { CashierStudent } from '@/types/database';
import { BalanceDetailView } from './BalanceDetailView';
import {
  BALANCE_STATUS_BADGE_VARIANTS,
  BALANCE_STATUS_LABELS,
  buildEnrollmentBalancesCsv,
  buildStudentSummaryCsv,
  formatDateVi,
  formatEnrollmentCode,
  formatVnd,
  formatVndDigits,
  readApiResponse,
  triggerCsvDownload,
} from './format';
import { StudentBalanceView } from './StudentBalanceView';

export interface BalancesWorkspaceProps {
  initialStudentId?: string;
  initialEnrollmentId?: string;
  initialClassId?: string;
  initialStatus?: BalanceStatusFilter;
  initialView?: BalanceViewMode;
}

type ActiveView =
  | { kind: 'list' }
  | { kind: 'student'; studentId: string }
  | { kind: 'detail'; enrollmentId: string; fromStudentId?: string };

const PAGE_SIZE = 10;

export function BalancesWorkspace({
  initialStudentId,
  initialEnrollmentId,
  initialClassId,
  initialStatus,
  initialView,
}: BalancesWorkspaceProps) {
  const session = useDashboardSession();
  const isCashier = session.role === 'cashier';
  const isAdvisor = session.role === 'advisor';

  const [activeView, setActiveView] = useState<ActiveView>(() => {
    if (initialEnrollmentId) {
      return {
        kind: 'detail',
        enrollmentId: initialEnrollmentId,
        fromStudentId: initialStudentId,
      };
    }
    if (initialStudentId) {
      return { kind: 'student', studentId: initialStudentId };
    }
    return { kind: 'list' };
  });

  const [viewMode, setViewMode] = useState<BalanceViewMode>(
    initialView ?? 'students'
  );
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [classFilter, setClassFilter] = useState(initialClassId ?? 'all');
  const [statusFilter, setStatusFilter] = useState<BalanceStatusFilter>(
    initialStatus ?? 'all'
  );
  const [sortBy, setSortBy] = useState<BalanceSortBy>('balance_desc');
  const [page, setPage] = useState(1);

  const [result, setResult] = useState<ListBalancesResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [studentViewData, setStudentViewData] = useState<{
    student: CashierStudent | null;
    enrollments: BalanceEnrollmentItem[];
  } | null>(null);
  const [studentViewLoading, setStudentViewLoading] = useState(false);
  const [studentViewError, setStudentViewError] = useState<string | null>(null);

  const [detail, setDetail] = useState<BalanceEnrollmentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchList = useCallback(async () => {
    const params = new URLSearchParams({
      view: viewMode,
      page: String(page),
      pageSize: String(PAGE_SIZE),
      status: statusFilter,
      sort: sortBy,
    });
    if (debouncedSearch.trim()) {
      params.set('search', debouncedSearch.trim());
    }
    if (classFilter !== 'all') {
      params.set('class_id', classFilter);
    }

    const response = await fetch(`/api/balances?${params.toString()}`);
    return readApiResponse<ListBalancesResult>(response);
  }, [viewMode, page, statusFilter, sortBy, debouncedSearch, classFilter]);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(async () => {
        if (!active) {
          return;
        }
        setLoading(true);
        setError(null);
        const res = await fetchList();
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
          setError('Không thể tải dữ liệu công nợ. Vui lòng thử lại.');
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
  }, [fetchList, reloadTick]);

  const loadStudentBalances = useCallback(async (studentId: string) => {
    setStudentViewLoading(true);
    setStudentViewError(null);
    try {
      const params = new URLSearchParams({
        view: 'enrollments',
        student_id: studentId,
        page: '1',
        pageSize: '100',
        sort: 'balance_desc',
      });
      const response = await fetch(`/api/balances?${params.toString()}`);
      const res = await readApiResponse<ListBalancesResult>(response);
      if (!res.ok) {
        setStudentViewError(res.error.message);
        return;
      }
      setStudentViewData({
        student: res.data.student_info,
        enrollments: res.data.items,
      });
    } catch {
      setStudentViewError(
        'Không thể tải công nợ của học viên. Vui lòng thử lại.'
      );
    } finally {
      setStudentViewLoading(false);
    }
  }, []);

  const loadEnrollmentDetail = useCallback(async (enrollmentId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const response = await fetch(`/api/balances/${enrollmentId}`);
      const res = await readApiResponse<BalanceEnrollmentDetail>(response);
      if (!res.ok) {
        setDetailError(res.error.message);
        return;
      }
      setDetail(res.data);
    } catch {
      setDetailError(
        'Không thể tải chi tiết công nợ lượt đăng ký. Vui lòng thử lại.'
      );
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialEnrollmentId) {
      void Promise.resolve().then(() =>
        loadEnrollmentDetail(initialEnrollmentId)
      );
    } else if (initialStudentId) {
      void Promise.resolve().then(() => loadStudentBalances(initialStudentId));
    }
  }, [
    initialEnrollmentId,
    initialStudentId,
    loadEnrollmentDetail,
    loadStudentBalances,
  ]);

  function openStudentView(studentId: string) {
    setActiveView({ kind: 'student', studentId });
    void loadStudentBalances(studentId);
  }

  function openDetailView(enrollmentId: string, fromStudentId?: string) {
    setActiveView({ kind: 'detail', enrollmentId, fromStudentId });
    void loadEnrollmentDetail(enrollmentId);
  }

  function handleResetFilters() {
    setSearch('');
    setDebouncedSearch('');
    setClassFilter('all');
    setStatusFilter('all');
    setSortBy('balance_desc');
    setPage(1);
    setExportError(null);
    setReloadTick((t) => t + 1);
  }

  async function handleExportListCsv() {
    setExportError(null);
    try {
      const params = new URLSearchParams({
        view: viewMode,
        page: '1',
        pageSize: '100',
        status: statusFilter,
        sort: sortBy,
      });
      if (debouncedSearch.trim()) {
        params.set('search', debouncedSearch.trim());
      }
      if (classFilter !== 'all') {
        params.set('class_id', classFilter);
      }

      const response = await fetch(`/api/balances?${params.toString()}`);
      const res = await readApiResponse<ListBalancesResult>(response);
      if (!res.ok) {
        setExportError(res.error.message);
        return;
      }

      if (viewMode === 'students') {
        if (res.data.students.length === 0) {
          return;
        }
        triggerCsvDownload(
          'danh-sach-cong-no-hoc-vien.csv',
          buildStudentSummaryCsv(res.data.students)
        );
      } else {
        if (res.data.items.length === 0) {
          return;
        }
        triggerCsvDownload(
          'danh-sach-cong-no-dang-ky.csv',
          buildEnrollmentBalancesCsv(res.data.items)
        );
      }
    } catch {
      setExportError('Không thể xuất tệp CSV. Vui lòng thử lại.');
    }
  }

  if (activeView.kind === 'detail') {
    const backStudentId = activeView.fromStudentId;
    return (
      <BalanceDetailView
        detail={detail}
        role={session.role}
        loading={detailLoading}
        error={detailError}
        onBackToList={() => {
          setActiveView({ kind: 'list' });
          setReloadTick((t) => t + 1);
        }}
        onBackToStudent={
          backStudentId
            ? () => {
                openStudentView(backStudentId);
              }
            : undefined
        }
        onRetry={() => void loadEnrollmentDetail(activeView.enrollmentId)}
      />
    );
  }

  if (activeView.kind === 'student') {
    return (
      <StudentBalanceView
        student={studentViewData?.student ?? null}
        enrollments={studentViewData?.enrollments ?? []}
        role={session.role}
        loading={studentViewLoading}
        error={studentViewError}
        onBack={() => {
          setActiveView({ kind: 'list' });
          setReloadTick((t) => t + 1);
        }}
        onRetry={() => void loadStudentBalances(activeView.studentId)}
        onSelectEnrollment={(enrollmentId) =>
          openDetailView(enrollmentId, activeView.studentId)
        }
      />
    );
  }

  const summary = result?.summary ?? {
    student_count: 0,
    unpaid_student_count: 0,
    enrollment_count: 0,
    open_enrollment_count: 0,
    total_applied_fee: 0,
    total_discount_amount: 0,
    total_amount_due: 0,
    total_paid: 0,
    total_balance: 0,
  };
  const students: StudentBalanceSummary[] = result?.students ?? [];
  const enrollmentRows: BalanceEnrollmentItem[] = result?.items ?? [];
  const classFacets = result?.facets.classes ?? [];
  const pagination = result?.pagination;

  const hasFilters =
    Boolean(debouncedSearch.trim()) ||
    classFilter !== 'all' ||
    statusFilter !== 'all' ||
    sortBy !== 'balance_desc';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tra cứu công nợ"
        description={
          isAdvisor
            ? 'Theo dõi số phải thu, đã thu và còn nợ theo học viên và từng lượt đăng ký (chỉ xem).'
            : 'Theo dõi số phải thu, đã thu và còn nợ theo học viên và từng lượt đăng ký. Đơn vị: VND.'
        }
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => setReloadTick((t) => t + 1)}
              disabled={loading}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              />
              <span>Làm mới</span>
            </Button>
            {isCashier && (
              <>
                <Link
                  href="/payments"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-white/75 px-4 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
                >
                  <ReceiptText className="h-4 w-4" />
                  <span>Sổ phiếu thu</span>
                </Link>
                <Link
                  href="/payments/new"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-4 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-colors hover:bg-[var(--primary-hover)]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Lập phiếu thu</span>
                </Link>
              </>
            )}
          </>
        }
      />

      {isAdvisor && (
        <AlertBanner
          variant="info"
          title="Chế độ chỉ xem dành cho Nhân viên tư vấn"
          message="Chỉ xem · Liên hệ Thu ngân để lập phiếu thu. Danh sách phiếu thu chi tiết và thao tác thu tiền thuộc quyền Thu ngân."
        />
      )}

      {exportError && (
        <AlertBanner
          variant="error"
          title="Không thể xuất CSV"
          message={exportError}
          onDismiss={() => setExportError(null)}
        />
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-content rounded-2xl px-4 py-3.5">
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Tổng phải thu
          </p>
          <p className="mt-1 text-xl font-extrabold tracking-[-0.02em] tabular-nums text-[var(--foreground)]">
            {formatVnd(summary.total_amount_due)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)] tabular-nums">
            {summary.enrollment_count} lượt đăng ký
          </p>
        </div>

        <div className="glass-content rounded-2xl px-4 py-3.5">
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Tổng đã thu
          </p>
          <p className="mt-1 text-xl font-extrabold tracking-[-0.02em] tabular-nums text-[var(--success)]">
            {formatVnd(summary.total_paid)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
            Đã ghi nhận từ phiếu thu
          </p>
        </div>

        <div className="glass-content rounded-2xl px-4 py-3.5">
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Tổng còn nợ
          </p>
          <p
            className={`mt-1 text-xl font-extrabold tracking-[-0.02em] tabular-nums ${
              summary.total_balance > 0
                ? 'text-[var(--warning-text)]'
                : 'text-[var(--success)]'
            }`}
          >
            {formatVnd(summary.total_balance)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
            Còn nợ = Phải thu − Đã thu
          </p>
        </div>

        <div className="glass-content rounded-2xl px-4 py-3.5">
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Học viên còn nợ
          </p>
          <p className="mt-1 text-xl font-extrabold tracking-[-0.02em] tabular-nums text-[var(--primary)]">
            {summary.unpaid_student_count} / {summary.student_count}
          </p>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)] tabular-nums">
            {summary.open_enrollment_count} đăng ký chưa thu đủ
          </p>
        </div>
      </div>

      <div className="glass-decorative space-y-3 rounded-2xl p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Chế độ xem công nợ"
            className="inline-flex w-full rounded-full border border-[var(--border)] bg-white/55 p-1 sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'students'}
              onClick={() => {
                setViewMode('students');
                setPage(1);
              }}
              className={`flex-1 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors sm:flex-initial ${
                viewMode === 'students'
                  ? 'bg-[var(--primary)] text-white shadow-[0_6px_14px_var(--primary-soft)]'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              }`}
            >
              Theo học viên
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'enrollments'}
              onClick={() => {
                setViewMode('enrollments');
                setPage(1);
              }}
              className={`flex-1 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors sm:flex-initial ${
                viewMode === 'enrollments'
                  ? 'bg-[var(--primary)] text-white shadow-[0_6px_14px_var(--primary-soft)]'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              }`}
            >
              Theo đăng ký
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={
                loading ||
                (viewMode === 'students'
                  ? students.length === 0
                  : enrollmentRows.length === 0)
              }
              onClick={() => void handleExportListCsv()}
            >
              <Download className="h-4 w-4" />
              <span>Xuất CSV</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleResetFilters}
              disabled={!hasFilters && !loading}
            >
              <RotateCcw className="h-4 w-4" />
              <span>Đặt lại</span>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-[1fr_220px_190px_200px]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setDebouncedSearch(search);
                  setPage(1);
                }
              }}
              placeholder="Tìm mã học viên, họ tên, SĐT, mã DK-..., lớp..."
              aria-label="Tìm kiếm công nợ"
              className="pl-10"
            />
          </div>

          <SelectInput
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Lọc theo khóa học hoặc lớp"
          >
            <option value="all">Tất cả khóa học / lớp</option>
            {classFacets.map((item) => (
              <option key={item.class_id} value={item.class_id}>
                {item.class_code} · {item.course_name}
              </option>
            ))}
          </SelectInput>

          <SelectInput
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as BalanceStatusFilter);
              setPage(1);
            }}
            aria-label="Lọc theo trạng thái công nợ"
          >
            <option value="all">Mọi trạng thái</option>
            <option value="outstanding">Còn nợ</option>
            <option value="unpaid">Chưa thu</option>
            <option value="partial">Thu một phần</option>
            <option value="paid">Đã thu đủ</option>
          </SelectInput>

          <SelectInput
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as BalanceSortBy);
              setPage(1);
            }}
            aria-label="Sắp xếp công nợ"
          >
            <option value="balance_desc">Còn nợ giảm dần</option>
            <option value="balance_asc">Còn nợ tăng dần</option>
            <option value="newest">Đăng ký mới nhất</option>
            <option value="name_asc">Tên học viên A–Z</option>
          </SelectInput>
        </div>
      </div>

      {error ? (
        <AlertBanner
          variant="error"
          title="Không thể tải danh sách công nợ"
          message={error}
          onRetry={() => setReloadTick((t) => t + 1)}
        />
      ) : loading ? (
        <TableSkeleton columns={6} rows={5} />
      ) : viewMode === 'students' ? (
        students.length === 0 ? (
          <EmptyState
            title={
              hasFilters
                ? 'Không tìm thấy công nợ phù hợp'
                : 'Chưa có dữ liệu công nợ'
            }
            description={
              hasFilters
                ? 'Thử thay đổi từ khóa tìm kiếm, lớp học hoặc trạng thái thanh toán.'
                : 'Khi học viên được đăng ký lớp học, công nợ sẽ tự động hiển thị tại đây.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={handleResetFilters}>
                  Xóa bộ lọc
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--muted-foreground)]">
              <p className="tabular-nums">
                Tổng còn nợ:{' '}
                <span className="font-bold text-[var(--foreground)]">
                  {formatVnd(summary.total_balance)}
                </span>{' '}
                · {summary.student_count} học viên · Đơn vị VND
              </p>
              <p className="inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)]">
                {isAdvisor && <Eye className="h-3.5 w-3.5" />}
                <span>
                  {isCashier
                    ? 'Chọn học viên để xem từng đăng ký trước khi lập phiếu.'
                    : 'Chọn học viên để xem chi tiết từng lượt đăng ký.'}
                </span>
              </p>
            </div>

            <TableScrollContainer>
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <caption className="sr-only">
                  Danh sách công nợ tổng hợp theo học viên
                </caption>
                <thead className="border-b border-[var(--border)] bg-white/55 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-left">
                      Học viên
                    </th>
                    <th scope="col" className="px-4 py-3 text-center">
                      Số lớp
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Phải thu
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Đã thu
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Còn nợ
                    </th>
                    <th scope="col" className="px-4 py-3 text-left">
                      Trạng thái
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Chi tiết
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/70 text-[var(--foreground)]">
                  {students.map((stu) => (
                    <tr
                      key={stu.student_id}
                      className="transition-colors hover:bg-white/45"
                    >
                      <td className="px-4 py-3 align-middle">
                        <button
                          type="button"
                          onClick={() => openStudentView(stu.student_id)}
                          className="group text-left"
                        >
                          <p className="font-semibold text-[var(--foreground)] group-hover:text-[var(--primary)] group-hover:underline">
                            {stu.student_name}
                          </p>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            <span className="font-mono">
                              {stu.student_code}
                            </span>
                            {stu.student_phone ? ` · ${stu.student_phone}` : ''}
                          </p>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-center align-middle tabular-nums">
                        <span className="font-medium text-[var(--foreground)]">
                          {stu.enrollment_count}
                        </span>
                        {stu.open_enrollment_count > 0 && (
                          <span className="block text-xs text-[var(--warning-text)]">
                            {stu.open_enrollment_count} còn nợ
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right align-middle font-medium tabular-nums text-[var(--foreground)]">
                        {formatVndDigits(stu.total_amount_due)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right align-middle font-medium tabular-nums text-[var(--success)]">
                        {formatVndDigits(stu.total_paid)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-right align-middle font-bold tabular-nums ${
                          stu.total_balance > 0
                            ? 'text-[var(--warning-text)]'
                            : 'text-[var(--success)]'
                        }`}
                      >
                        {formatVndDigits(stu.total_balance)}
                      </td>
                      <td className="px-4 py-3 align-middle">
                        <Badge
                          variant={
                            BALANCE_STATUS_BADGE_VARIANTS[stu.payment_status]
                          }
                        >
                          {BALANCE_STATUS_LABELS[stu.payment_status]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right align-middle">
                        <button
                          type="button"
                          onClick={() => openStudentView(stu.student_id)}
                          className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-[#1f3a68]/10 hover:text-[var(--primary-hover)]"
                        >
                          <span>Xem</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-[var(--border)] bg-white/60 font-bold text-[var(--foreground)]">
                  <tr>
                    <td className="px-4 py-3">Tổng (toàn bộ lọc)</td>
                    <td className="px-4 py-3 text-center tabular-nums">
                      {summary.enrollment_count}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                      {formatVndDigits(summary.total_amount_due)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-[var(--success)]">
                      {formatVndDigits(summary.total_paid)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right tabular-nums ${
                        summary.total_balance > 0
                          ? 'text-[var(--warning-text)]'
                          : 'text-[var(--success)]'
                      }`}
                    >
                      {formatVndDigits(summary.total_balance)}
                    </td>
                    <td className="px-4 py-3" colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </TableScrollContainer>
          </div>
        )
      ) : enrollmentRows.length === 0 ? (
        <EmptyState
          title={
            hasFilters
              ? 'Không tìm thấy lượt đăng ký phù hợp'
              : 'Chưa có lượt đăng ký nào'
          }
          description={
            hasFilters
              ? 'Thử thay đổi từ khóa tìm kiếm (ví dụ mã DK-..., tên học viên, lớp) hoặc bộ lọc.'
              : 'Khi học viên đăng ký lớp học, công nợ từng lượt đăng ký sẽ hiển thị tại đây.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={handleResetFilters}>
                Xóa bộ lọc
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-2.5">
          <p className="text-sm tabular-nums text-[var(--muted-foreground)]">
            Tổng còn nợ:{' '}
            <span className="font-bold text-[var(--foreground)]">
              {formatVnd(summary.total_balance)}
            </span>{' '}
            · {summary.enrollment_count} đăng ký · Đơn vị VND
          </p>

          <TableScrollContainer>
            <table className="w-full min-w-[880px] border-collapse text-sm">
              <caption className="sr-only">
                Danh sách công nợ theo từng lượt đăng ký
              </caption>
              <thead className="border-b border-[var(--border)] bg-white/55 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left">
                    Đăng ký / Lớp
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    Học viên
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Giá gốc
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Giảm
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Phải thu
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Đã thu
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Còn nợ
                  </th>
                  <th scope="col" className="px-4 py-3 text-left">
                    Trạng thái
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Chi tiết
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/70 text-[var(--foreground)]">
                {enrollmentRows.map((row) => (
                  <tr
                    key={row.enrollment_id}
                    className="transition-colors hover:bg-white/45"
                  >
                    <td className="px-4 py-3 align-middle">
                      <button
                        type="button"
                        onClick={() => openDetailView(row.enrollment_id)}
                        className="group text-left"
                      >
                        <span className="whitespace-nowrap font-mono text-xs font-semibold text-[var(--primary)] group-hover:underline">
                          {formatEnrollmentCode(row.enrollment_id)}
                        </span>
                        <span className="mt-0.5 block font-semibold text-[var(--foreground)]">
                          {row.class_code}
                        </span>
                        <span className="block text-xs text-[var(--muted-foreground)]">
                          {row.course_name} · {formatDateVi(row.created_at)}
                        </span>
                      </button>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <button
                        type="button"
                        onClick={() => openStudentView(row.student_id)}
                        className="group text-left"
                      >
                        <p className="font-medium text-[var(--foreground)] group-hover:text-[var(--primary)] group-hover:underline">
                          {row.student_name}
                        </p>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          <span className="font-mono">{row.student_code}</span>
                          {row.student_phone ? ` · ${row.student_phone}` : ''}
                        </p>
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right align-middle tabular-nums text-[var(--muted-foreground)]">
                      {formatVndDigits(row.applied_fee)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right align-middle tabular-nums text-[var(--muted-foreground)]">
                      {row.discount_amount > 0 ? (
                        <div>
                          <span>{formatVndDigits(row.discount_amount)}</span>
                          <span className="block text-xs text-[var(--muted-foreground)]">
                            {row.discount_percent}%
                          </span>
                        </div>
                      ) : (
                        '0'
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right align-middle font-medium tabular-nums text-[var(--foreground)]">
                      {formatVndDigits(row.amount_due)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right align-middle font-medium tabular-nums text-[var(--success)]">
                      {formatVndDigits(row.total_paid)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right align-middle font-bold tabular-nums ${
                        row.balance > 0
                          ? 'text-[var(--warning-text)]'
                          : 'text-[var(--success)]'
                      }`}
                    >
                      {formatVndDigits(row.balance)}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <Badge
                        variant={
                          BALANCE_STATUS_BADGE_VARIANTS[row.payment_status]
                        }
                      >
                        {BALANCE_STATUS_LABELS[row.payment_status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right align-middle">
                      <button
                        type="button"
                        onClick={() => openDetailView(row.enrollment_id)}
                        className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-[#1f3a68]/10 hover:text-[var(--primary-hover)]"
                      >
                        <span>Xem</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-[var(--border)] bg-white/60 font-bold text-[var(--foreground)]">
                <tr>
                  <td className="px-4 py-3" colSpan={2}>
                    Tổng (toàn bộ lọc)
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {formatVndDigits(summary.total_applied_fee)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {formatVndDigits(summary.total_discount_amount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {formatVndDigits(summary.total_amount_due)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-[var(--success)]">
                    {formatVndDigits(summary.total_paid)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 py-3 text-right tabular-nums ${
                      summary.total_balance > 0
                        ? 'text-[var(--warning-text)]'
                        : 'text-[var(--success)]'
                    }`}
                  >
                    {formatVndDigits(summary.total_balance)}
                  </td>
                  <td className="px-4 py-3" colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </TableScrollContainer>
        </div>
      )}

      {!error && pagination && pagination.totalPages > 1 && (
        <div className="glass-decorative flex flex-col items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row">
          <p className="tabular-nums">
            Trang{' '}
            <span className="font-semibold text-[var(--foreground)]">
              {pagination.page}
            </span>{' '}
            /{' '}
            <span className="font-semibold text-[var(--foreground)]">
              {pagination.totalPages}
            </span>{' '}
            (tổng {pagination.total}{' '}
            {viewMode === 'students' ? 'học viên' : 'lượt đăng ký'})
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Trang trước
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
            >
              Trang sau
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
