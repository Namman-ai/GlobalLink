'use client';

import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pencil,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  FormField,
  LoadingState,
  SelectInput,
  TextInput,
} from '@/components/ui';
import { ROLE_LABELS, USER_ROLES } from '@/lib/auth/permissions';
import type { AccountDetail } from '@/services/accounts.service';
import type { UserRole } from '@/types/database';
import {
  ROLE_BADGE_VARIANTS,
  ROLE_SCOPE_SUMMARIES,
  describeRoleTransition,
  formatDateTimeVi,
  readApiResponse,
  validateFullNameClient,
  validatePasswordClient,
} from './format';

export interface AccountNotice {
  title: string;
  message: string;
}

export interface AccountDetailViewProps {
  account: AccountDetail | null;
  currentUserId: string;
  loading: boolean;
  error: string | null;
  successNotice: AccountNotice | null;
  onBack: () => void;
  onRetry: () => void;
  onUpdated: (updated: AccountDetail, notice: AccountNotice) => void;
  onDismissSuccess: () => void;
}

type DetailSubMode = 'overview' | 'changeRole' | 'resetPassword' | 'editName';

export function AccountDetailView({
  account,
  currentUserId,
  loading,
  error,
  successNotice,
  onBack,
  onRetry,
  onUpdated,
  onDismissSuccess,
}: AccountDetailViewProps) {
  const [subMode, setSubMode] = useState<DetailSubMode>('overview');
  const [actionError, setActionError] = useState<AccountNotice | null>(null);
  const [saving, setSaving] = useState(false);

  const [draftRole, setDraftRole] = useState<UserRole>('advisor');
  const [draftPassword, setDraftPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [draftFullName, setDraftFullName] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);

  const [confirmToggleOpen, setConfirmToggleOpen] = useState(false);
  const [toggling, setToggling] = useState(false);

  const [pendingLeaveAction, setPendingLeaveAction] = useState<
    (() => void) | null
  >(null);

  const isSelf = Boolean(account && account.id === currentUserId);

  const isSubFormDirty = Boolean(
    account &&
      ((subMode === 'changeRole' && draftRole !== account.role) ||
        (subMode === 'resetPassword' && draftPassword.length > 0) ||
        (subMode === 'editName' && draftFullName !== account.full_name))
  );

  function resetSubForms() {
    setSubMode('overview');
    setFieldError(null);
    setDraftPassword('');
    setShowPassword(false);
  }

  function requestLeaveSubForm(action: () => void) {
    if (saving || toggling) {
      return;
    }
    if (isSubFormDirty) {
      setPendingLeaveAction(() => action);
      return;
    }
    action();
  }

  function openChangeRole() {
    if (!account || isSelf) {
      return;
    }
    onDismissSuccess();
    setActionError(null);
    setFieldError(null);
    setDraftRole(account.role);
    setSubMode('changeRole');
  }

  function openResetPassword() {
    if (!account) {
      return;
    }
    onDismissSuccess();
    setActionError(null);
    setFieldError(null);
    setDraftPassword('');
    setShowPassword(false);
    setSubMode('resetPassword');
  }

  function openEditName() {
    if (!account) {
      return;
    }
    onDismissSuccess();
    setActionError(null);
    setFieldError(null);
    setDraftFullName(account.full_name);
    setSubMode('editName');
  }

  async function patchAccount(
    payload: Record<string, unknown>,
    fallbackErrorTitle: string
  ) {
    if (!account) {
      return null;
    }
    const response = await fetch(`/api/admin/accounts/${account.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await readApiResponse<AccountDetail>(response);
    if (!result.ok) {
      if (result.error.field && subMode !== 'overview') {
        setFieldError(result.error.message);
      } else {
        setActionError({
          title: fallbackErrorTitle,
          message: result.error.message,
        });
      }
      return null;
    }
    return result.data;
  }

  async function handleSaveRole(event: FormEvent) {
    event.preventDefault();
    if (!account || saving) {
      return;
    }
    if (draftRole === account.role) {
      setFieldError('Vui lòng chọn vai trò khác vai trò hiện tại.');
      return;
    }
    setActionError(null);
    setFieldError(null);
    setSaving(true);
    try {
      const oldRoleLabel = ROLE_LABELS[account.role];
      const newRoleLabel = ROLE_LABELS[draftRole];
      const updated = await patchAccount(
        { role: draftRole },
        'Không thể cập nhật vai trò'
      );
      if (!updated) {
        return;
      }
      resetSubForms();
      onUpdated(updated, {
        title: 'Đã cập nhật vai trò',
        message: `${updated.email} đã chuyển từ ${oldRoleLabel} sang ${newRoleLabel}. Nhân viên cần đăng nhập lại.`,
      });
    } catch {
      setActionError({
        title: 'Không thể cập nhật vai trò',
        message:
          'Không thể kết nối đến máy chủ. Vai trò tài khoản chưa thay đổi.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword(event: FormEvent) {
    event.preventDefault();
    if (!account || saving) {
      return;
    }
    const pwdError = validatePasswordClient(draftPassword);
    if (pwdError) {
      setFieldError(pwdError);
      return;
    }
    setActionError(null);
    setFieldError(null);
    setSaving(true);
    try {
      const updated = await patchAccount(
        { password: draftPassword },
        'Không thể đặt lại mật khẩu'
      );
      if (!updated) {
        return;
      }
      resetSubForms();
      onUpdated(updated, {
        title: 'Đã đặt lại mật khẩu',
        message: `Gửi riêng mật khẩu mới cho ${updated.full_name}.`,
      });
    } catch {
      setActionError({
        title: 'Không thể đặt lại mật khẩu',
        message:
          'Không thể kết nối đến máy chủ. Mật khẩu cũ của tài khoản vẫn giữ nguyên.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveName(event: FormEvent) {
    event.preventDefault();
    if (!account || saving) {
      return;
    }
    const nameError = validateFullNameClient(draftFullName);
    if (nameError) {
      setFieldError(nameError);
      return;
    }
    setActionError(null);
    setFieldError(null);
    setSaving(true);
    try {
      const updated = await patchAccount(
        { full_name: draftFullName.trim() },
        'Không thể cập nhật họ tên'
      );
      if (!updated) {
        return;
      }
      resetSubForms();
      onUpdated(updated, {
        title: 'Đã cập nhật họ tên',
        message: `Hồ sơ tài khoản ${updated.email} đã được cập nhật.`,
      });
    } catch {
      setActionError({
        title: 'Không thể cập nhật họ tên',
        message: 'Không thể kết nối đến máy chủ. Họ tên tài khoản chưa thay đổi.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmToggleActive() {
    if (!account || toggling) {
      return;
    }
    const nextActive = !account.is_active;
    const errorTitle = nextActive
      ? 'Không thể mở khóa tài khoản'
      : 'Không thể khóa tài khoản';

    setActionError(null);
    setToggling(true);
    try {
      const response = await fetch(`/api/admin/accounts/${account.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: nextActive }),
      });
      const result = await readApiResponse<AccountDetail>(response);
      setConfirmToggleOpen(false);
      if (!result.ok) {
        setActionError({
          title: errorTitle,
          message: `${result.error.message} Trạng thái tài khoản chưa thay đổi.`,
        });
        return;
      }

      onUpdated(
        result.data,
        nextActive
          ? {
              title: 'Đã mở khóa tài khoản',
              message: `${result.data.full_name} có thể đăng nhập lại với vai trò ${ROLE_LABELS[result.data.role]}.`,
            }
          : {
              title: 'Đã khóa tài khoản',
              message: `Nhân viên ${result.data.full_name} không thể đăng nhập cho đến khi tài khoản được mở khóa.`,
            }
      );
    } catch {
      setConfirmToggleOpen(false);
      setActionError({
        title: errorTitle,
        message:
          'Hệ thống không phản hồi. Trạng thái tài khoản chưa thay đổi.',
      });
    } finally {
      setToggling(false);
    }
  }

  const headingBySubMode: Record<DetailSubMode, string> = {
    overview: 'Chi tiết tài khoản',
    changeRole: 'Thay đổi vai trò',
    resetPassword: 'Đặt lại mật khẩu',
    editName: 'Sửa họ và tên',
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <button
        type="button"
        onClick={() => requestLeaveSubForm(onBack)}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Về danh sách tài khoản</span>
      </button>

      {loading && <LoadingState label="Đang tải chi tiết tài khoản..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải chi tiết tài khoản"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && account && (
        <div className="glass-content space-y-6 rounded-3xl p-6 sm:p-7">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={ROLE_BADGE_VARIANTS[account.role]}>
                {ROLE_LABELS[account.role]}
              </Badge>
              <Badge variant={account.is_active ? 'success' : 'danger'}>
                {account.is_active ? 'Đang hoạt động' : 'Đã khóa'}
              </Badge>
              {isSelf && (
                <Badge variant="info">Tài khoản đang đăng nhập</Badge>
              )}
            </div>
            <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
              {headingBySubMode[subMode]}
            </h2>
            <p className="min-w-0 text-sm text-[var(--muted-foreground)]">
              <span className="font-semibold text-[var(--foreground)]">
                {account.full_name}
              </span>{' '}
              · <span className="font-mono break-all">{account.email || '—'}</span>
            </p>
          </div>

          {successNotice && subMode === 'overview' && (
            <AlertBanner
              variant="success"
              title={successNotice.title}
              message={successNotice.message}
              onDismiss={onDismissSuccess}
            />
          )}

          {actionError && (
            <AlertBanner
              variant="error"
              title={actionError.title}
              message={actionError.message}
              onDismiss={() => setActionError(null)}
            />
          )}

          {!account.is_active && subMode === 'overview' && (
            <AlertBanner
              variant="warning"
              title="Tài khoản đã khóa"
              message="Nhân viên không thể đăng nhập cho đến khi tài khoản được mở khóa."
            />
          )}

          {subMode === 'overview' && (
            <>
              <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4">
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-sm text-[var(--muted-foreground)]">Họ và tên</dt>
                  <dd className="text-sm font-semibold text-[var(--foreground)]">
                    {account.full_name}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="shrink-0 text-sm text-[var(--muted-foreground)]">Email đăng nhập</dt>
                  <dd className="min-w-0 break-all font-mono text-sm font-semibold text-[var(--foreground)] sm:text-right">
                    {account.email || 'Chưa có email'}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
                  <dt className="text-sm text-[var(--muted-foreground)]">Vai trò</dt>
                  <dd className="space-y-1 sm:max-w-md sm:text-right">
                    <p className="text-sm font-semibold text-[var(--foreground)]">
                      {ROLE_LABELS[account.role]}
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {ROLE_SCOPE_SUMMARIES[account.role]}
                    </p>
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-sm text-[var(--muted-foreground)]">Trạng thái</dt>
                  <dd className="text-sm font-semibold text-[var(--foreground)]">
                    {account.is_active ? 'Đang hoạt động' : 'Đã khóa'}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-sm text-[var(--muted-foreground)]">Ngày tạo</dt>
                  <dd className="text-sm tabular-nums text-[var(--foreground)]/85">
                    {formatDateTimeVi(account.created_at)}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-sm text-[var(--muted-foreground)]">
                    Đăng nhập gần nhất
                  </dt>
                  <dd className="text-sm tabular-nums text-[var(--foreground)]/85">
                    {formatDateTimeVi(
                      account.last_sign_in_at,
                      'Chưa đăng nhập'
                    )}
                  </dd>
                </div>
              </dl>

              {account.is_active ? (
                <div className="space-y-3 border-t border-[var(--border)] pt-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      onClick={openChangeRole}
                      disabled={isSelf}
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Thay đổi vai trò</span>
                    </Button>
                    <Button variant="secondary" onClick={openEditName}>
                      <Pencil className="h-4 w-4" />
                      <span>Sửa họ tên</span>
                    </Button>
                    <Button variant="secondary" onClick={openResetPassword}>
                      <KeyRound className="h-4 w-4" />
                      <span>Đặt lại mật khẩu</span>
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => {
                        onDismissSuccess();
                        setActionError(null);
                        setConfirmToggleOpen(true);
                      }}
                      disabled={isSelf}
                    >
                      <Lock className="h-4 w-4" />
                      <span>Khóa tài khoản</span>
                    </Button>
                  </div>
                  {isSelf && (
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Không thể tự đổi vai trò hoặc tự khóa tài khoản quản trị
                      đang đăng nhập.
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-5">
                  <Button
                    variant="primary"
                    onClick={() => {
                      onDismissSuccess();
                      setActionError(null);
                      setConfirmToggleOpen(true);
                    }}
                  >
                    <Unlock className="h-4 w-4" />
                    <span>Mở khóa tài khoản</span>
                  </Button>
                </div>
              )}
            </>
          )}

          {subMode === 'changeRole' && (
            <form onSubmit={handleSaveRole} className="space-y-5" noValidate>
              <FormField
                htmlFor="account-new-role"
                label="Vai trò mới"
                required
                hint="Mỗi tài khoản nội bộ chỉ có đúng một vai trò."
                error={fieldError ?? undefined}
              >
                <SelectInput
                  id="account-new-role"
                  value={draftRole}
                  onChange={(event) => {
                    setDraftRole(event.target.value as UserRole);
                    if (fieldError) {
                      setFieldError(null);
                    }
                  }}
                  hasError={Boolean(fieldError)}
                  disabled={saving}
                >
                  {USER_ROLES.map((itemRole) => (
                    <option key={itemRole} value={itemRole}>
                      {ROLE_LABELS[itemRole]}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              {draftRole !== account.role && (
                <AlertBanner
                  variant="warning"
                  title="Thay đổi quyền truy cập"
                  message={describeRoleTransition(
                    account.email || account.full_name,
                    account.role,
                    draftRole
                  )}
                />
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] pt-5 sm:flex-row sm:justify-end">
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => requestLeaveSubForm(resetSubForms)}
                  className="w-full sm:w-auto"
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={saving}
                  loadingText="Đang lưu vai trò..."
                  disabled={draftRole === account.role}
                  className="w-full sm:w-auto"
                >
                  Lưu vai trò
                </Button>
              </div>
            </form>
          )}

          {subMode === 'resetPassword' && (
            <form
              onSubmit={handleResetPassword}
              className="space-y-5"
              noValidate
            >
              <FormField
                htmlFor="account-new-password"
                label="Mật khẩu mới"
                required
                hint="Tối thiểu 8 ký tự. Chỉ chia sẻ riêng với chủ tài khoản."
                error={fieldError ?? undefined}
              >
                <div className="relative">
                  <TextInput
                    id="account-new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={draftPassword}
                    onChange={(event) => {
                      setDraftPassword(event.target.value);
                      if (fieldError) {
                        setFieldError(null);
                      }
                    }}
                    placeholder="Nhập mật khẩu mới"
                    maxLength={128}
                    hasError={Boolean(fieldError)}
                    disabled={saving}
                    className="pr-20"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-pressed={showPassword}
                    className="absolute top-1/2 right-2 inline-flex -translate-y-1/2 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/70 hover:text-[var(--foreground)] disabled:opacity-50"
                  >
                    {showPassword ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Ẩn</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Hiện</span>
                      </>
                    )}
                  </button>
                </div>
              </FormField>

              <AlertBanner
                variant="warning"
                title="Mật khẩu cũ sẽ hết hiệu lực"
                message="Sau khi đặt lại, nhân viên dùng mật khẩu mới để đăng nhập."
              />

              <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] pt-5 sm:flex-row sm:justify-end">
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => requestLeaveSubForm(resetSubForms)}
                  className="w-full sm:w-auto"
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={saving}
                  loadingText="Đang đặt lại..."
                  className="w-full sm:w-auto"
                >
                  Đặt lại mật khẩu
                </Button>
              </div>
            </form>
          )}

          {subMode === 'editName' && (
            <form onSubmit={handleSaveName} className="space-y-5" noValidate>
              <FormField
                htmlFor="account-edit-name"
                label="Họ và tên"
                required
                error={fieldError ?? undefined}
              >
                <TextInput
                  id="account-edit-name"
                  value={draftFullName}
                  onChange={(event) => {
                    setDraftFullName(event.target.value);
                    if (fieldError) {
                      setFieldError(null);
                    }
                  }}
                  placeholder="Nhập họ và tên nhân viên"
                  maxLength={200}
                  hasError={Boolean(fieldError)}
                  disabled={saving}
                />
              </FormField>

              <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] pt-5 sm:flex-row sm:justify-end">
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => requestLeaveSubForm(resetSubForms)}
                  className="w-full sm:w-auto"
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={saving}
                  loadingText="Đang lưu..."
                  className="w-full sm:w-auto"
                >
                  Lưu họ tên
                </Button>
              </div>
            </form>
          )}

          <ConfirmDialog
            open={confirmToggleOpen}
            title={
              account.is_active
                ? `Khóa tài khoản ${account.email || account.full_name}?`
                : `Mở khóa tài khoản ${account.email || account.full_name}?`
            }
            description={`${account.full_name} · ${ROLE_LABELS[account.role]}`}
            warningText={
              account.is_active
                ? `${account.full_name} sẽ không thể đăng nhập. Hồ sơ nhân viên vẫn được giữ lại.`
                : `${account.full_name} có thể đăng nhập lại với vai trò ${ROLE_LABELS[account.role]}.`
            }
            confirmLabel={
              account.is_active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'
            }
            cancelLabel="Quay lại"
            variant={account.is_active ? 'danger' : 'primary'}
            loading={toggling}
            onConfirm={handleConfirmToggleActive}
            onCancel={() => setConfirmToggleOpen(false)}
          />

          <ConfirmDialog
            open={Boolean(pendingLeaveAction)}
            title="Bỏ thay đổi chưa lưu?"
            description="Nếu rời trang, bạn sẽ mất những thay đổi vừa nhập."
            confirmLabel="Bỏ thay đổi"
            cancelLabel="Tiếp tục sửa"
            variant="danger"
            onConfirm={() => {
              const nextAction = pendingLeaveAction;
              setPendingLeaveAction(null);
              nextAction?.();
            }}
            onCancel={() => setPendingLeaveAction(null)}
          />
        </div>
      )}
    </div>
  );
}
