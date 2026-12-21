'use client';

import Link from 'next/link';
import { useLayoutEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';

interface LoginFormProps {
  nextPath?: string;
  initialError?: string | null;
}

interface FieldErrors {
  email?: string;
  password?: string;
}

interface LoginApiResponse {
  data?: {
    redirectTo?: string;
  };
  error?: {
    code?: string;
    message?: string;
    field?: string;
  };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginForm({ nextPath, initialError = null }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(initialError);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  useLayoutEffect(() => {
    return () => {
      setEmail('');
      setPassword('');
      setShowPassword(false);
      setIsSubmitting(false);
      setFieldErrors({});
      setFormError(initialError);
    };
  }, [initialError]);

  function validateInputs(): boolean {
    const nextFieldErrors: FieldErrors = {};
    const normalizedEmail = email.trim();

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      nextFieldErrors.email = 'Vui lòng nhập địa chỉ email hợp lệ';
    }

    if (password.length === 0) {
      nextFieldErrors.password = 'Vui lòng nhập mật khẩu';
    }

    setFieldErrors(nextFieldErrors);
    return Object.keys(nextFieldErrors).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setFormError(null);
    if (!validateInputs()) {
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          next: nextPath,
        }),
      });

      let payload: LoginApiResponse = {};
      try {
        payload = (await response.json()) as LoginApiResponse;
      } catch {
        payload = {};
      }

      if (!response.ok) {
        const errorMessage =
          payload.error?.message ??
          'Không thể đăng nhập lúc này, vui lòng thử lại';
        const errorField = payload.error?.field;

        if (errorField === 'email' || errorField === 'password') {
          setFieldErrors({ [errorField]: errorMessage });
        }
        setFormError(errorMessage);
        setIsSubmitting(false);
        return;
      }

      const rawRedirect = payload.data?.redirectTo;
      const redirectTo =
        typeof rawRedirect === 'string' &&
        rawRedirect.startsWith('/') &&
        !rawRedirect.startsWith('//')
          ? rawRedirect
          : '/';
      setPassword('');
      setShowPassword(false);
      window.location.replace(redirectTo);
    } catch {
      setFormError('Không thể kết nối đến máy chủ, vui lòng thử lại');
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-8">
      <div className="glass-content glass-lift w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="mb-6 text-center">
          <Link
            href="/"
            aria-label="Về trang chủ Global Link"
            className="mx-auto mb-4 inline-flex items-center justify-center rounded-2xl p-1 transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
          >
            <BrandLogo variant="mark" size="lg" alt="Global Link" />
          </Link>
          <h1 className="text-2xl font-extrabold tracking-[-0.025em] text-[var(--foreground)]">
            Đăng nhập Global Link
          </h1>
          <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
            Dành cho quản trị viên, nhân viên học vụ, nhân viên tư vấn &amp; thu ngân
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-sm font-semibold text-[var(--foreground)]"
            >
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                disabled={isSubmitting}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                  if (formError) {
                    setFormError(null);
                  }
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                placeholder="name@globallink.edu.vn"
                className={`w-full rounded-xl border bg-white/80 py-2.5 pr-3.5 pl-10 text-sm text-[var(--foreground)] outline-none transition-all placeholder:text-[var(--foreground)]/45 focus:bg-white focus:ring-3 disabled:bg-white/45 disabled:text-[var(--muted-foreground)] ${
                  fieldErrors.email
                    ? 'border-[var(--danger)]/70 focus:border-[var(--danger)] focus:ring-[var(--danger)]/15'
                    : 'border-[var(--input)] focus:border-[var(--primary)] focus:ring-[var(--primary)]/15'
                }`}
              />
            </div>
            {fieldErrors.email && (
              <p id="email-error" className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-sm font-semibold text-[var(--foreground)]"
            >
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                disabled={isSubmitting}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                  if (formError) {
                    setFormError(null);
                  }
                }}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password ? 'password-error' : undefined
                }
                placeholder="••••••••"
                className={`w-full rounded-xl border bg-white/80 py-2.5 pr-20 pl-10 text-sm text-[var(--foreground)] outline-none transition-all placeholder:text-[var(--foreground)]/45 focus:bg-white focus:ring-3 disabled:bg-white/45 disabled:text-[var(--muted-foreground)] ${
                  fieldErrors.password
                    ? 'border-[var(--danger)]/70 focus:border-[var(--danger)] focus:ring-[var(--danger)]/15'
                    : 'border-[var(--input)] focus:border-[var(--primary)] focus:ring-[var(--primary)]/15'
                }`}
              />
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-pressed={showPassword}
                className="absolute top-1/2 right-2 inline-flex -translate-y-1/2 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/75 hover:text-[var(--foreground)] disabled:opacity-50"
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
            {fieldErrors.password && (
              <p id="password-error" className="mt-1.5 text-xs font-medium text-[var(--danger)]">
                {fieldErrors.password}
              </p>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-[#9d373d]/25 bg-[#9d373d]/10 px-3.5 py-2.5 text-xs text-[#6f2328]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--primary)] py-2.5 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Đang đăng nhập...</span>
              </>
            ) : (
              <span>Đăng nhập</span>
            )}
          </button>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
          <Link href="/" className="font-semibold transition-colors hover:text-[var(--primary)]">
            ← Quay lại trang chủ
          </Link>
          <span>Tài khoản do quản trị viên cấp</span>
        </div>
      </div>
    </div>
  );
}
