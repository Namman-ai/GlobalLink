'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, RotateCcw, Search } from 'lucide-react';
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
  ConsultationItem,
  ConsultationListResult,
} from '@/services/consultations.service';
import type { ConsultStatus } from '@/types/database';
import { ConsultationDetailView } from './ConsultationDetailView';
import {
  CONSULT_STATUS_BADGE_VARIANTS,
  CONSULT_STATUS_LABELS,
  CONSULT_STATUS_OPTIONS,
  buildPaginationFallbackNotice,
  buildSavedNotice,
  formatDateTimeVi,
  getEmptyFilterTitle,
  readApiResponse,
  type ConsultationNotice,
} from './format';

type StatusFilter = 'all' | ConsultStatus;

type ActiveView =
  | { kind: 'list' }
  | { kind: 'detail'; consultationId: string };

interface PendingFallbackCheck {
  updated: Pick<ConsultationItem, 'request_code' | 'status'>;
  previousPage: number;
  filterSnapshot: StatusFilter;
}

const PAGE_SIZE = 10;

export function ConsultationsWorkspace() {
  const session = useDashboardSession();
  const canRead = session.role === 'advisor' || session.role === 'admin';
  const canEdit = session.role === 'advisor';

  const [view, setView] = useState<ActiveView>({ kind: 'list' });
  const [listNotice, setListNotice] = useState<ConsultationNotice | null>(null);
  const [detailNotice, setDetailNotice] = useState<ConsultationNotice | null>(
    null
  );
  const [pendingFallbackCheck, setPendingFallbackCheck] =
    useState<PendingFallbackCheck | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  const [listResult, setListResult] = useState<ConsultationListResult | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [selectedDetail, setSelectedDetail] = useState<ConsultationItem | null>(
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

  const fetchListData = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedSearch.trim()) {
      params.set('search', debouncedSearch.trim());
    }
    if (statusFilter !== 'all') {
      params.set('status', statusFilter);
    }
    const response = await fetch(`/api/consultations?${params.toString()}`);
    return readApiResponse<ConsultationListResult>(response);
  }, [page, debouncedSearch, statusFilter]);

  const fetchDetailData = useCallback(async (consultationId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const response = await fetch(`/api/consultations/${consultationId}`);
      const result = await readApiResponse<ConsultationItem>(response);
      if (!result.ok) {
        setDetailError(result.error.message);
        return;
      }
      setSelectedDetail(result.data);
    } catch {
      setDetailError('Không thể tải chi tiết yêu cầu tư vấn. Vui lòng thử lại.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canRead) {
      return;
    }
    let active = true;
    Promise.resolve()
      .then(async () => {
        if (!active) {
          return;
        }
        setLoading(true);
        setError(null);
        const result = await fetchListData();
        if (!active) {
          return;
        }
        if (!result.ok) {
          setError(result.error.message);
          return;
        }

        const data = result.data;
        if (
          pendingFallbackCheck &&
          data.pagination.total > 0 &&
          page > data.pagination.totalPages
        ) {
          const nextPage = data.pagination.totalPages;
          const fallbackNotice = buildPaginationFallbackNotice(
            pendingFallbackCheck.updated,
            pendingFallbackCheck.filterSnapshot,
            data.pagination.total,
            pendingFallbackCheck.previousPage,
            nextPage
          );
          setPendingFallbackCheck(null);
          setListNotice({
            variant: 'info',
            title: fallbackNotice.title,
            message: fallbackNotice.message,
          });
          setPage(nextPage);
          return;
        }

        if (pendingFallbackCheck) {
          setPendingFallbackCheck(null);
        }

        setListResult(data);
      })
      .catch(() => {
        if (active) {
          setError('Kiểm tra kết nối và thử lại.');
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
  }, [canRead, fetchListData, reloadTick, page, pendingFallbackCheck]);

  if (!canRead) {
    return (
      <AlertBanner
        variant="error"
        title="Không có quyền truy cập"
        message="Chỉ nhân viên tư vấn và quản trị viên mới được phép truy cập mục yêu cầu tư vấn."
      />
    );
  }

  function openDetail(consultationId: string) {
    setDetailNotice(null);
    setSelectedDetail(null);
    setView({ kind: 'detail', consultationId });
    void fetchDetailData(consultationId);
  }

  function resetFilters() {
    setSearch('');
    setDebouncedSearch('');
    setStatusFilter('all');
    setPage(1);
    setListNotice(null);
  }

  function handleSelectStatus(nextStatus: StatusFilter) {
    setStatusFilter(nextStatus);
    setPage(1);
    setListNotice(null);
  }

  if (view.kind === 'detail') {
    return (
      <ConsultationDetailView
        consultation={selectedDetail}
        loading={detailLoading}
        error={detailError}
        canEdit={canEdit}
        successNotice={detailNotice}
        onBack={() => {
          setDetailNotice(null);
          setView({ kind: 'list' });
        }}
        onRetry={() => void fetchDetailData(view.consultationId)}
        onReloadDetail={() => fetchDetailData(view.consultationId)}
        onUpdated={(updated) => {
          const notice = buildSavedNotice(updated, statusFilter);
          setReloadTick((t) => t + 1);

          if (notice.leftActiveFilter) {
            setDetailNotice(null);
            setSelectedDetail(updated);
            setListNotice({
              variant: 'success',
              title: notice.title,
              message: notice.message,
            });
            setPendingFallbackCheck({
              updated: {
                request_code: updated.request_code,
                status: updated.status,
              },
              previousPage: page,
              filterSnapshot: statusFilter,
            });
            setView({ kind: 'list' });
            return;
          }

          setSelectedDetail(updated);
          setDetailNotice({
            variant: 'success',
            title: notice.title,
            message: notice.message,
          });
        }}
        onDismissSuccess={() => setDetailNotice(null)}
      />
    );
  }

  const items = listResult?.items ?? [];
  const pagination = listResult?.pagination;
  const summary = listResult?.summary;
  const hasSearch = debouncedSearch.trim().length > 0;
  const hasFilter = hasSearch || statusFilter !== 'all';
  const isDatabaseEmpty = (summary?.totalAll ?? 0) === 0 && !hasFilter;

  const columns: readonly DataTableColumn<ConsultationItem>[] = [
    {
      key: 'customer',
      header: 'Khách / Mã yêu cầu',
      cell: (row) => (
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => openDetail(row.id)}
            className="text-left text-sm font-semibold text-[var(--foreground)] transition-colors hover:text-[var(--primary)] hover:underline"
          >
            {row.full_name}
          </button>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted-foreground)]">
            <span className="font-mono font-medium text-[var(--foreground)]/80">
              {row.request_code}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatDateTimeVi(row.created_at)}</span>
          </div>
          <p className="text-xs text-[var(--muted-foreground)]">{row.contact}</p>
        </div>
      ),
    },
    {
      key: 'content',
      header: 'Nội dung',
      cell: (row) => (
        <div className="max-w-md space-y-1">
          <p className="line-clamp-2 text-sm text-[var(--foreground)]/85">
            {row.content}
          </p>
          {row.staff_note && (
            <p className="text-xs text-[var(--muted-foreground)]">
              Đã có ghi chú nội bộ
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'handler',
      header: 'Người xử lý',
      cell: (row) => {
        const label =
          row.handled_by_name ??
          (row.handled_by ? 'Nhân viên tư vấn' : 'Chưa có');
        return (
          <span
            className={
              row.handled_by
                ? 'text-sm text-[var(--foreground)]/85'
                : 'text-sm text-[var(--muted-foreground)]/75'
            }
          >
            {label}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      cell: (row) => (
        <Badge variant={CONSULT_STATUS_BADGE_VARIANTS[row.status]}>
          {CONSULT_STATUS_LABELS[row.status]}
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
          aria-label={`Xem yêu cầu ${row.request_code} của ${row.full_name}`}
          className="whitespace-nowrap"
        >
          <span>Chi tiết</span>
          <ChevronRight className="h-4 w-4 shrink-0" />
        </Button>
      ),
    },
  ];

  const summaryCards: Array<{
    key: StatusFilter;
    label: string;
    count: number;
  }> = [
    { key: 'all', label: 'Tất cả', count: summary?.totalAll ?? 0 },
    { key: 'new', label: 'Mới', count: summary?.byStatus.new ?? 0 },
    {
      key: 'processing',
      label: 'Đang xử lý',
      count: summary?.byStatus.processing ?? 0,
    },
    {
      key: 'done',
      label: 'Đã hoàn thành',
      count: summary?.byStatus.done ?? 0,
    },
    { key: 'closed', label: 'Đã đóng', count: summary?.byStatus.closed ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Yêu cầu tư vấn"
        description={
          canEdit
            ? 'Tiếp nhận, phân loại trạng thái và ghi chú xử lý các yêu cầu tư vấn từ khách hàng.'
            : 'Theo dõi danh sách và tiến độ xử lý yêu cầu tư vấn từ khách hàng (chế độ chỉ xem).'
        }
        actions={
          !canEdit ? <Badge variant="neutral">Chỉ xem (Admin)</Badge> : undefined
        }
      />

      {listNotice && (
        <AlertBanner
          variant={listNotice.variant ?? 'success'}
          title={listNotice.title}
          message={listNotice.message}
          onDismiss={() => setListNotice(null)}
        />
      )}

      {summary && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {summaryCards.map((card) => {
            const active = statusFilter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => handleSelectStatus(card.key)}
                className={`rounded-2xl border px-4 py-3 text-left transition-all ${
                  active
                    ? 'border-[var(--primary)]/40 bg-[#1f3a68]/10 text-[var(--primary)] shadow-[0_6px_16px_var(--primary-soft)] backdrop-blur-md'
                    : 'glass-content text-[var(--foreground)] hover:bg-white/75'
                }`}
              >
                <p
                  className={`text-xs font-semibold ${
                    active
                      ? 'text-[var(--primary)]'
                      : 'text-[var(--muted-foreground)]'
                  }`}
                >
                  {card.label}
                </p>
                <p
                  className={`mt-1 text-xl font-extrabold tracking-[-0.02em] tabular-nums ${
                    active
                      ? 'text-[var(--primary)]'
                      : 'text-[var(--foreground)]'
                  }`}
                >
                  {card.count}
                </p>
              </button>
            );
          })}
        </div>
      )}

      <div className="space-y-4">
        <div className="glass-decorative grid grid-cols-1 gap-3 rounded-2xl p-4 md:grid-cols-12">
          <div className="relative md:col-span-5 lg:col-span-6">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <TextInput
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm theo mã yêu cầu, tên khách hoặc liên hệ"
              aria-label="Tìm kiếm yêu cầu tư vấn"
              className="pl-10"
            />
          </div>

          <div className="md:col-span-4 lg:col-span-3">
            <SelectInput
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(event) =>
                handleSelectStatus(event.target.value as StatusFilter)
              }
            >
              <option value="all">Tất cả trạng thái</option>
              {CONSULT_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectInput>
          </div>

          <div className="flex items-center justify-between gap-2 md:col-span-3 md:justify-end lg:col-span-3">
            {pagination && !error && !loading && (
              <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-[var(--muted-foreground)]">
                {pagination.total} yêu cầu
              </span>
            )}
            {hasFilter && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                title="Xóa bộ lọc"
                className="whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>Đặt lại</span>
              </Button>
            )}
          </div>
        </div>

        {error ? (
          <AlertBanner
            variant="error"
            title="Không tải được danh sách"
            message={error}
            onRetry={() => setReloadTick((t) => t + 1)}
          />
        ) : (
          <DataTable
            columns={columns}
            data={items}
            rowKey={(row) => row.id}
            loading={loading}
            caption="Danh sách yêu cầu tư vấn"
            minWidthClassName="min-w-[740px]"
            emptyTitle={
              isDatabaseEmpty
                ? 'Chưa có yêu cầu tư vấn'
                : getEmptyFilterTitle(statusFilter, hasSearch)
            }
            emptyDescription={
              isDatabaseEmpty
                ? 'Yêu cầu của khách sẽ xuất hiện tại đây sau khi gửi thành công.'
                : 'Chọn tất cả trạng thái để xem các yêu cầu khác.'
            }
            emptyAction={
              !isDatabaseEmpty && hasFilter ? (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Xem tất cả
                </Button>
              ) : undefined
            }
          />
        )}

        {pagination && pagination.totalPages > 1 && !loading && !error && (
          <div className="glass-decorative flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm text-[var(--muted-foreground)]">
            <span className="tabular-nums">
              Trang{' '}
              <strong className="font-semibold text-[var(--foreground)]">
                {pagination.page}
              </strong>{' '}
              / {pagination.totalPages} · {pagination.total} yêu cầu
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trước
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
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
    </div>
  );
}
