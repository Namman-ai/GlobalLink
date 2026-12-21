'use client';

import { useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  FormField,
  SelectInput,
  TextInput,
} from '@/components/ui';
import { ROLE_LABELS, USER_ROLES } from '@/lib/auth/permissions';
import type { AccountDetail } from '@/services/accounts.service';
import type { UserRole } from '@/types/database';
import {
  ROLE_SCOPE_SUMMARIES,
  readApiResponse,
  validateCreateAccountClient,
} from './format';

export interface AccountCreateFormProps {
  onCancel: () => void;
  onCreated: (account: AccountDetail) => void;
}

export function AccountCreateForm({
  onCancel,
  onCreated,
}: AccountCreateFormProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('advisor');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const isDirty =
    fullName.trim().length > 0 ||
    email.trim().length > 0 ||
    password.length > 0 ||
    role !== 'advisor';

  function requestLeave() {
    if (submitting) {
      return;
    }
    if (isDirty) {
      setConfirmLeaveOpen(true);
      return;
    }
    onCancel();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setSubmitError(null);
    const errors = validateCreateAccountClient({ fullName, email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          role,
          password,
        }),
      });

      const result = await readApiResponse<AccountDetail>(response);
      if (!result.ok) {
        if (result.error.field) {
          setFieldErrors((prev) => ({
            ...prev,
            [result.error.field!]: result.error.message,
          }));
        } else {
          setSubmitError(result.error.message);
        }
        return;
      }

      onCreated(result.data);
    } catch {
      setSubmitError(
        'Thông tin bạn vừa nhập vẫn còn trên biểu mẫu. Kiểm tra kết nối rồi thử tạo lại.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <button
        type="button"
        onClick={requestLeave}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Về danh sách tài khoản</span>
      </button>

      <div className="glass-content rounded-3xl p-6 sm:p-7">
        <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
          Tạo tài khoản
        </h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Cấp tài khoản nội bộ cho nhân viên trung tâm. Hệ thống không mở tự
          đăng ký công khai.
        </p>

        {submitError && (
          <AlertBanner
            variant="error"
            title="Chưa tạo được tài khoản"
            message={submitError}
            className="mt-4"
          />
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
          <FormField
            htmlFor="account-full-name"
            label="Họ và tên"
            required
            error={fieldErrors.full_name}
          >
            <TextInput
              id="account-full-name"
              value={fullName}
              onChange={(event) => {
                setFullName(event.target.value);
                if (fieldErrors.full_name) {
                  setFieldErrors((prev) => ({ ...prev, full_name: '' }));
                }
              }}
              placeholder="Ví dụ: Trần Thị Mai"
              maxLength={200}
              hasError={Boolean(fieldErrors.full_name)}
              disabled={submitting}
            />
          </FormField>

          <FormField
            htmlFor="account-email"
            label="Email tài khoản"
            required
            error={fieldErrors.email}
          >
            <TextInput
              id="account-email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: '' }));
                }
              }}
              placeholder="Ví dụ: mai.tuvan@globallink.edu.vn"
              maxLength={254}
              hasError={Boolean(fieldErrors.email)}
              disabled={submitting}
            />
          </FormField>

          <FormField
            htmlFor="account-role"
            label="Vai trò"
            required
            hint="Mỗi tài khoản chỉ có một vai trò."
            error={fieldErrors.role}
          >
            <SelectInput
              id="account-role"
              value={role}
              onChange={(event) => {
                setRole(event.target.value as UserRole);
                if (fieldErrors.role) {
                  setFieldErrors((prev) => ({ ...prev, role: '' }));
                }
              }}
              hasError={Boolean(fieldErrors.role)}
              disabled={submitting}
            >
              {USER_ROLES.map((itemRole) => (
                <option key={itemRole} value={itemRole}>
                  {ROLE_LABELS[itemRole]}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <p className="glass-decorative rounded-2xl px-3.5 py-2.5 text-xs text-[var(--muted-foreground)]">
            <span className="font-semibold text-[var(--foreground)]">
              Phạm vi quyền ({ROLE_LABELS[role]}):{' '}
            </span>
            {ROLE_SCOPE_SUMMARIES[role]}
          </p>

          <FormField
            htmlFor="account-password"
            label="Mật khẩu"
            required
            hint="Tối thiểu 8 ký tự. Chỉ chia sẻ mật khẩu với người nhận tài khoản."
            error={fieldErrors.password}
          >
            <div className="relative">
              <TextInput
                id="account-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: '' }));
                  }
                }}
                placeholder="Nhập mật khẩu tạm cho nhân viên"
                maxLength={128}
                hasError={Boolean(fieldErrors.password)}
                disabled={submitting}
                className="pr-20"
              />
              <button
                type="button"
                disabled={submitting}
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

          <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] pt-5 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={requestLeave}
              disabled={submitting}
              className="w-full sm:w-auto"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              loadingText="Đang tạo tài khoản..."
              className="w-full sm:w-auto"
            >
              Tạo tài khoản
            </Button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={confirmLeaveOpen}
        title="Bỏ thay đổi chưa lưu?"
        description="Nếu rời trang, bạn sẽ mất những thay đổi vừa nhập."
        confirmLabel="Bỏ thay đổi"
        cancelLabel="Tiếp tục sửa"
        variant="danger"
        onConfirm={() => {
          setConfirmLeaveOpen(false);
          onCancel();
        }}
        onCancel={() => setConfirmLeaveOpen(false)}
      />
    </div>
  );
}
