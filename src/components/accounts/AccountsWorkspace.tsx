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
import { ROLE_LABELS, USER_ROLES } from '@/lib/auth/permissions';
import type {
  AccountDetail,
  AccountListItem,
  AccountListResult,
} from '@/services/accounts.service';
import type { UserRole } from '@/types/database';
import { AccountCreateForm } from './AccountCreateForm';
import { AccountDetailView, type AccountNotice } from './AccountDetailView';
import { ROLE_BADGE_VARIANTS, readApiResponse } from './format';

type StatusFilter = 'all' | 'active' | 'locked';
type RoleFilter = 'all' | UserRole;

type ActiveView =
  | { kind: 'list' }
  | { kind: 'create' }
  | { kind: 'detail'; accountId: string };

const PAGE_SIZE = 10;

export function AccountsWorkspace() {
  const session = useDashboardSession();

  const [view, setView] = useState<ActiveView>({ kind: 'list' });
  const [detailNotice, setDetailNotice] = useState<AccountNotice | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);

  const [accountsResult, setAccountsResult] =
    useState<AccountListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [accountDetail, setAccountDetail] = useState<AccountDetail | null>(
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

  const fetchAccountsData = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (debouncedSearch.trim()) {
      params.set('search', debouncedSearch.trim());
    }
    if (roleFilter !== 'all') {
      params.set('role', roleFilter);
    }
    if (statusFilter !== 'all') {
      params.set('is_active', statusFilter === 'active' ? 'true' : 'false');
    }

    const response = await fetch(`/api/admin/accounts?${params.toString()}`);
    return readApiResponse<AccountListResult>(response);
  }, [page, debouncedSearch, roleFilter, statusFilter]);

  const fetchAccountDetail = useCallback(async (accountId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const response = await fetch(`/api/admin/accounts/${accountId}`);
      const result = await readApiResponse<AccountDetail>(response);
      if (!result.ok) {
        setDetailError(result.error.message);
        return;
      }
      setAccountDetail(result.data);
    } catch {
      setDetailError('Không thể tải chi tiết tài khoản. Vui lòng thử lại.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session.role !== 'admin') {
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
        const result = await fetchAccountsData();
        if (!active) {
          return;
        }
        if (!result.ok) {
          setError(result.error.message);
        } else {
          setAccountsResult(result.data);
        }
      })
      .catch(() => {
        if (active) {
          setError('Không thể tải danh sách tài khoản. Vui lòng thử lại.');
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
  }, [session.role, fetchAccountsData, reloadTick]);

  if (session.role !== 'admin') {
    return (
      <AlertBanner
        variant="error"
        title="Không có quyền truy cập"
        message="Chỉ quản trị viên (Admin) mới được phép truy cập chức năng quản lý tài khoản và vai trò."
      />
    );
  }

  function openDetail(accountId: string, notice?: AccountNotice) {
    setDetailNotice(notice ?? null);
    setView({ kind: 'detail', accountId });
    void fetchAccountDetail(accountId);
  }

  function resetFilters() {
    setSearch('');
    setDebouncedSearch('');
    setRoleFilter('all');
    setStatusFilter('all');
    setPage(1);
  }

  if (view.kind === 'create') {
    return (
      <AccountCreateForm
        onCancel={() => setView({ kind: 'list' })}
        onCreated={(createdAccount) => {
          setReloadTick((t) => t + 1);
          setAccountDetail(createdAccount);
          setDetailLoading(false);
          setDetailError(null);
          setDetailNotice({
            title: `Đã tạo tài khoản ${createdAccount.email}`,
            message: `Gửi riêng thông tin đăng nhập cho ${createdAccount.full_name}.`,
          });
          setView({ kind: 'detail', accountId: createdAccount.id });
        }}
      />
    );
  }

  if (view.kind === 'detail') {
    return (
      <AccountDetailView
        account={accountDetail}
        currentUserId={session.id}
        loading={detailLoading}
        error={detailError}
        successNotice={detailNotice}
        onBack={() => {
          setDetailNotice(null);
          setView({ kind: 'list' });
        }}
        onRetry={() => void fetchAccountDetail(view.accountId)}
        onUpdated={(updated, notice) => {
          setAccountDetail(updated);
          setDetailNotice(notice);
          setReloadTick((t) => t + 1);
        }}
        onDismissSuccess={() => setDetailNotice(null)}
      />
    );
  }

  const accounts = accountsResult?.items ?? [];
  const pagination = accountsResult?.pagination;
  const summary = accountsResult?.summary;
  const hasFilter =
    debouncedSearch.trim() !== '' ||
    roleFilter !== 'all' ||
    statusFilter !== 'all';

  const columns: readonly DataTableColumn<AccountListItem>[] = [
    {
      key: 'email',
      header: 'Tài khoản',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openDetail(row.id)}
            className="break-all text-left font-mono text-sm font-semibold text-[var(--foreground)] transition-colors hover:text-[var(--primary)] hover:underline"
          >
            {row.email || 'Chưa có email'}
          </button>
          {row.id === session.id && <Badge variant="info">Bạn</Badge>}
        </div>
      ),
    },
    {
      key: 'full_name',
      header: 'Họ và tên',
      cell: (row) => (
        <span className="font-medium text-[var(--foreground)]">
          {row.full_name}
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Vai trò',
      align: 'center',
      cell: (row) => (
        <Badge variant={ROLE_BADGE_VARIANTS[row.role]}>
          {ROLE_LABELS[row.role]}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      cell: (row) => (
        <Badge variant={row.is_active ? 'success' : 'danger'}>
          {row.is_active ? 'Đang hoạt động' : 'Đã khóa'}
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
          aria-label={`Xem chi tiết tài khoản ${row.email || row.full_name}`}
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
        title="Tài khoản"
        description="Cấp tài khoản nội bộ, phân vai trò duy nhất và khóa hoặc mở khóa quyền đăng nhập của nhân viên."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setDetailNotice(null);
              setView({ kind: 'create' });
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Tạo tài khoản</span>
          </Button>
        }
      />

      <div className="space-y-4">
        <div className="glass-decorative grid grid-cols-1 gap-3 rounded-2xl p-4 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <TextInput
              aria-label="Tìm theo họ tên hoặc email tài khoản"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm theo họ tên hoặc email tài khoản..."
              className="pl-10"
            />
          </div>

          <div className="md:col-span-3">
            <SelectInput
              aria-label="Lọc theo vai trò"
              value={roleFilter}
              onChange={(event) => {
                setRoleFilter(event.target.value as RoleFilter);
                setPage(1);
              }}
            >
              <option value="all">Mọi vai trò</option>
              {USER_ROLES.map((itemRole) => (
                <option key={itemRole} value={itemRole}>
                  {ROLE_LABELS[itemRole]}
                </option>
              ))}
            </SelectInput>
          </div>

          <div className="md:col-span-3">
            <SelectInput
              aria-label="Lọc theo trạng thái tài khoản"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as StatusFilter);
                setPage(1);
              }}
            >
              <option value="all">Mọi trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="locked">Đã khóa</option>
            </SelectInput>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--muted-foreground)]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="font-semibold tabular-nums text-[var(--foreground)]">
              {pagination ? `${pagination.total} nhân viên` : ''}
            </p>
            {summary && (
              <p className="text-xs tabular-nums text-[var(--muted-foreground)]">
                Đang hoạt động: {summary.activeAccounts} · Đã khóa:{' '}
                {summary.lockedAccounts}
              </p>
            )}
          </div>

          {hasFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Xóa tìm kiếm</span>
            </button>
          )}
        </div>

        <DataTable
          columns={columns}
          data={accounts}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={() => setReloadTick((t) => t + 1)}
          caption="Danh sách tài khoản nhân viên"
          emptyTitle={
            hasFilter
              ? 'Không tìm thấy tài khoản'
              : 'Chưa có tài khoản nhân viên'
          }
          emptyDescription={
            hasFilter
              ? 'Kiểm tra lại tên hoặc email tài khoản.'
              : 'Bắt đầu bằng cách tạo tài khoản đầu tiên cho nhân viên trung tâm.'
          }
          emptyAction={
            hasFilter ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Xóa tìm kiếm
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setView({ kind: 'create' })}
              >
                <Plus className="h-4 w-4" />
                <span>Tạo tài khoản</span>
              </Button>
            )
          }
        />

        {pagination && pagination.totalPages > 1 && (
          <div className="glass-decorative flex items-center justify-between rounded-2xl px-4 py-3 text-sm">
            <span className="tabular-nums text-[var(--muted-foreground)]">
              Trang{' '}
              <strong className="font-semibold text-[var(--foreground)]">
                {pagination.page}
              </strong>{' '}
              / {pagination.totalPages}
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
