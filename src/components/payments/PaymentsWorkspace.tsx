'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Plus, RotateCcw, Search } from 'lucide-react';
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
  ListPaymentsResult,
  PaymentDetail,
  PaymentListItem,
} from '@/services/payments.service';
import type { PaymentMethod } from '@/types/database';
import { PaymentDetailView } from './PaymentDetailView';
import {
  formatDateVi,
  formatEnrollmentCode,
  formatPaymentCode,
  formatTimeVi,
  formatVnd,
  PAYMENT_METHOD_BADGE_VARIANTS,
  PAYMENT_METHOD_LABELS,
  readApiResponse,
} from './format';

export interface PaymentsWorkspaceProps {
  initialPaymentId?: string;
  initialEnrollmentId?: string;
  initialStudentId?: string;
}

type ActiveView =
  | { kind: 'list' }
  | { kind: 'detail'; paymentId: string };

type MethodUiFilter = 'all' | PaymentMethod;

const PAGE_SIZE = 10;

export function PaymentsWorkspace({
  initialPaymentId,
  initialEnrollmentId,
  initialStudentId,
}: PaymentsWorkspaceProps) {
  const [view, setView] = useState<ActiveView>(
    initialPaymentId
      ? { kind: 'detail', paymentId: initialPaymentId }
      : { kind: 'list' }
  );

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<MethodUiFilter>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [enrollmentFilter, setEnrollmentFilter] = useState(
    initialEnrollmentId ?? ''
  );
  const [studentFilter, setStudentFilter] = useState(initialStudentId ?? '');
  const [page, setPage] = useState(1);

  const [result, setResult] = useState<ListPaymentsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [detail, setDetail] = useState<PaymentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchPayments = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedSearch.trim()) {
      params.set('search', debouncedSearch.trim());
    }
    if (methodFilter !== 'all') {
      params.set('method', methodFilter);
    }
    if (dateFilter) {
      params.set('date', dateFilter);
    }
    if (enrollmentFilter) {
      params.set('enrollment_id', enrollmentFilter);
    }
    if (studentFilter) {
      params.set('student_id', studentFilter);
    }

    const response = await fetch(`/api/payments?${params.toString()}`);
    return readApiResponse<ListPaymentsResult>(response);
  }, [
    page,
    debouncedSearch,
    methodFilter,
    dateFilter,
    enrollmentFilter,
    studentFilter,
  ]);

  const fetchPaymentDetail = useCallback(async (paymentId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const response = await fetch(`/api/payments/${paymentId}`);
      const res = await readApiResponse<PaymentDetail>(response);
      if (!res.ok) {
        setDetailError(res.error.message);
        return;
      }
      setDetail(res.data);
    } catch {
      setDetailError('Không thể tải chi tiết phiếu thu. Vui lòng thử lại.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialPaymentId) {
      void Promise.resolve().then(() => fetchPaymentDetail(initialPaymentId));
    }
  }, [initialPaymentId, fetchPaymentDetail]);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(async () => {
        if (!active) {
          return;
        }
        setLoading(true);
        setError(null);
        const res = await fetchPayments();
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
          setError('Không thể tải danh sách phiếu thu. Vui lòng thử lại.');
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
  }, [fetchPayments, reloadTick]);

  function openDetail(paymentId: string) {
    setView({ kind: 'detail', paymentId });
    void fetchPaymentDetail(paymentId);
  }

  function handleResetFilters() {
    setSearch('');
    setDebouncedSearch('');
    setMethodFilter('all');
    setDateFilter('');
    setEnrollmentFilter('');
    setStudentFilter('');
    setPage(1);
    setReloadTick((t) => t + 1);
  }

  if (view.kind === 'detail') {
    return (
      <PaymentDetailView
        detail={detail}
        loading={detailLoading}
        error={detailError}
        onBack={() => setView({ kind: 'list' })}
        onRetry={() => void fetchPaymentDetail(view.paymentId)}
      />
    );
  }

  const rows = result?.items ?? [];
  const pagination = result?.pagination;
  const summary = result?.summary ?? {
    total_amount: 0,
    cash_amount: 0,
    bank_transfer_amount: 0,
    receipt_count: 0,
  };

  const hasFilters =
    Boolean(debouncedSearch.trim()) ||
    methodFilter !== 'all' ||
    Boolean(dateFilter) ||
    Boolean(enrollmentFilter) ||
    Boolean(studentFilter);

  const columns: DataTableColumn<PaymentListItem>[] = [
    {
      key: 'receipt',
      header: 'Phiếu / Thời gian',
      cell: (row) => (
        <div>
          <button
            type="button"
            onClick={() => openDetail(row.id)}
            className="whitespace-nowrap font-mono text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            {formatPaymentCode(row.id)}
          </button>
          <span className="mt-0.5 block text-xs tabular-nums text-[var(--muted-foreground)]">
            {formatDateVi(row.paid_at)} · {formatTimeVi(row.paid_at)}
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
            {row.student_name || '—'}
          </p>
          <p className="text-xs text-[var(--muted-foreground)]">
            <span className="font-mono">{row.student_code}</span>
            {row.student_phone ? ` · ${row.student_phone}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'enrollment',
      header: 'Đăng ký / Lớp',
      cell: (row) => (
        <div>
          <p className="font-medium text-[var(--foreground)]">
            <span className="whitespace-nowrap font-mono text-xs text-[var(--muted-foreground)]">
              {formatEnrollmentCode(row.enrollment_id)}
            </span>{' '}
            · {row.class_code || '—'}
          </p>
          <p className="text-xs text-[var(--muted-foreground)]">{row.course_name || '—'}</p>
        </div>
      ),
    },
    {
      key: 'method',
      header: 'Phương thức',
      cell: (row) => (
        <Badge variant={PAYMENT_METHOD_BADGE_VARIANTS[row.method]}>
          {PAYMENT_METHOD_LABELS[row.method]}
        </Badge>
      ),
    },
    {
      key: 'amount',
      header: 'Số tiền thu',
      align: 'right',
      cell: (row) => (
        <div className="text-right">
          <span className="whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
            {formatVnd(row.amount)}
          </span>
          <span className="mt-0.5 block whitespace-nowrap text-xs tabular-nums text-[var(--muted-foreground)]">
            {row.enrollment_balance > 0
              ? `Còn nợ ${formatVnd(row.enrollment_balance)}`
              : 'Đã thu đủ'}
          </span>
        </div>
      ),
    },
    {
      key: 'note',
      header: 'Ghi chú',
      cell: (row) => (
        <span className="line-clamp-2 max-w-[200px] text-xs text-[var(--muted-foreground)]">
          {row.note ?? '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Chi tiết',
      align: 'right',
      cell: (row) => (
        <button
          type="button"
          onClick={() => openDetail(row.id)}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-white/70 hover:text-[var(--primary-hover)]"
        >
          <span>Xem</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sổ phiếu thu"
        description="Tra cứu các phiếu thu học phí đã ghi nhận. Phiếu thu đã lập chỉ thêm, không sửa hoặc xóa (BR12)."
        actions={
          <Link
            href="/payments/new"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-5 py-2 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)]"
          >
            <Plus className="h-4 w-4" />
            <span>Lập phiếu thu mới</span>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-content rounded-2xl px-4 py-3.5">
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">Số phiếu thu</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-[var(--foreground)]">
            {summary.receipt_count} phiếu
          </p>
        </div>
        <div className="glass-content rounded-2xl px-4 py-3.5">
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">Tổng đã thu</p>
          <p className="mt-1 whitespace-nowrap text-xl font-extrabold tabular-nums text-[var(--primary)]">
            {formatVnd(summary.total_amount)}
          </p>
        </div>
        <div className="glass-content rounded-2xl px-4 py-3.5">
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">Tiền mặt</p>
          <p className="mt-1 whitespace-nowrap text-xl font-extrabold tabular-nums text-[var(--foreground)]">
            {formatVnd(summary.cash_amount)}
          </p>
        </div>
        <div className="glass-content rounded-2xl px-4 py-3.5">
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">Chuyển khoản</p>
          <p className="mt-1 whitespace-nowrap text-xl font-extrabold tabular-nums text-[var(--success)]">
            {formatVnd(summary.bank_transfer_amount)}
          </p>
        </div>
      </div>

      {(enrollmentFilter || studentFilter) && (
        <AlertBanner
          variant="info"
          title="Đang lọc theo ngữ cảnh"
          message={
            enrollmentFilter
              ? `Hiển thị các phiếu thu của lượt đăng ký ${formatEnrollmentCode(enrollmentFilter)}.`
              : 'Hiển thị các phiếu thu của học viên đã chọn.'
          }
          onDismiss={() => {
            setEnrollmentFilter('');
            setStudentFilter('');
            setPage(1);
          }}
        />
      )}

      <div className="glass-decorative grid grid-cols-1 gap-3 rounded-2xl p-3.5 lg:grid-cols-[1fr_200px_180px_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <TextInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã phiếu PT-..., mã/tên học viên, lớp, ghi chú..."
            aria-label="Tìm kiếm phiếu thu"
            className="pl-10"
          />
        </div>

        <SelectInput
          value={methodFilter}
          onChange={(e) => {
            setMethodFilter(e.target.value as MethodUiFilter);
            setPage(1);
          }}
          aria-label="Lọc theo phương thức thanh toán"
        >
          <option value="all">Mọi phương thức</option>
          <option value="cash">Tiền mặt</option>
          <option value="bank_transfer">Chuyển khoản</option>
        </SelectInput>

        <TextInput
          type="date"
          value={dateFilter}
          onChange={(e) => {
            setDateFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Lọc theo ngày thu"
        />

        <Button
          variant="secondary"
          onClick={handleResetFilters}
          disabled={!hasFilters && !loading}
        >
          <RotateCcw className="h-4 w-4" />
          <span>Đặt lại</span>
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={rows}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        onRetry={() => setReloadTick((t) => t + 1)}
        emptyTitle={
          hasFilters
            ? 'Không tìm thấy phiếu thu phù hợp'
            : 'Chưa có phiếu thu nào được ghi nhận'
        }
        emptyDescription={
          hasFilters
            ? 'Thử thay đổi từ khóa tìm kiếm, phương thức hoặc ngày thu.'
            : 'Nhấn "Lập phiếu thu mới" để ghi nhận khoản thu học phí đầu tiên.'
        }
        emptyAction={
          hasFilters ? (
            <Button variant="secondary" onClick={handleResetFilters}>
              Xóa bộ lọc
            </Button>
          ) : (
            <Link
              href="/payments/new"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] hover:bg-[var(--primary-hover)]"
            >
              <Plus className="h-4 w-4" />
              <span>Lập phiếu thu mới</span>
            </Link>
          )
        }
        caption="Danh sách phiếu thu học phí"
        minWidthClassName="min-w-[820px]"
      />

      {pagination && pagination.totalPages > 1 && (
        <div className="glass-decorative flex flex-col items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm tabular-nums text-[var(--muted-foreground)] sm:flex-row">
          <p>
            Trang{' '}
            <span className="font-semibold text-[var(--foreground)]">
              {pagination.page}
            </span>{' '}
            /{' '}
            <span className="font-semibold text-[var(--foreground)]">
              {pagination.totalPages}
            </span>{' '}
            (tổng {pagination.total} phiếu thu)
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
