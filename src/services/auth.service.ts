import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_ROUTE_BY_ROLE,
  canAccessRoute,
  isUserRole,
} from '@/lib/auth/permissions';
import {
  INACTIVE_ACCOUNT_MESSAGE,
  type SessionUser,
} from '@/lib/auth/session';
import type { ErrorCode } from '@/types/api';
import type { UserRole } from '@/types/database';

export const INVALID_CREDENTIALS_MESSAGE = 'Email hoặc mật khẩu không đúng';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 128;

export interface LoginInput {
  email: string;
  password: string;
  next?: string | null;
}

export interface LoginResult {
  user: SessionUser;
  redirectTo: string;
}

export interface LogoutResult {
  loggedOut: true;
}

export type ValidateLoginResult =
  | { ok: true; data: LoginInput }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export class AuthServiceError extends Error {
  readonly code: ErrorCode;
  readonly overrideMessage?: string;
  readonly field?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'AuthServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

/**
 * Kiểm tra dữ liệu đầu vào của `POST /api/auth/login`.
 * Chuẩn hóa email (trim + lowercase) và giữ nguyên mật khẩu (không trim).
 */
export function validateLoginPayload(body: unknown): ValidateLoginResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Dữ liệu đăng nhập không hợp lệ',
    };
  }

  const record = body as Record<string, unknown>;
  const rawEmail = record.email;
  const rawPassword = record.password;
  const rawNext = record.next;

  if (typeof rawEmail !== 'string') {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      field: 'email',
      message: 'Vui lòng nhập địa chỉ email hợp lệ',
    };
  }

  const email = rawEmail.trim().toLowerCase();
  if (
    email.length === 0 ||
    email.length > MAX_EMAIL_LENGTH ||
    !EMAIL_REGEX.test(email)
  ) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      field: 'email',
      message: 'Vui lòng nhập địa chỉ email hợp lệ',
    };
  }

  if (typeof rawPassword !== 'string' || rawPassword.length === 0) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      field: 'password',
      message: 'Vui lòng nhập mật khẩu',
    };
  }

  if (rawPassword.length > MAX_PASSWORD_LENGTH) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      field: 'password',
      message: 'Mật khẩu vượt quá độ dài cho phép',
    };
  }

  return {
    ok: true,
    data: {
      email,
      password: rawPassword,
      next: typeof rawNext === 'string' ? rawNext : undefined,
    },
  };
}

/**
 * Xác định đường dẫn điều hướng an toàn sau khi đăng nhập thành công theo vai trò.
 * Chặn open redirect, đường dẫn vòng `/login` / `/forbidden` và đường dẫn ngoài quyền.
 */
export function resolvePostLoginRedirect(
  role: UserRole,
  nextPath?: string | null
): string {
  const defaultRoute = DEFAULT_ROUTE_BY_ROLE[role];

  if (typeof nextPath !== 'string') {
    return defaultRoute;
  }

  const trimmed = nextPath.trim();
  if (
    trimmed.length === 0 ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    /[\r\n\\]/.test(trimmed)
  ) {
    return defaultRoute;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, 'http://localhost');
  } catch {
    return defaultRoute;
  }

  if (parsed.origin !== 'http://localhost') {
    return defaultRoute;
  }

  if (
    parsed.pathname === '/login' ||
    parsed.pathname.startsWith('/login/') ||
    parsed.pathname === '/forbidden' ||
    parsed.pathname.startsWith('/forbidden/')
  ) {
    return defaultRoute;
  }

  if (!canAccessRoute(role, parsed.pathname)) {
    return defaultRoute;
  }

  return `${parsed.pathname}${parsed.search}`;
}

interface AuthErrorLike {
  status?: number;
  code?: string;
  name?: string;
  message?: string;
}

function mapSignInAuthError(error: unknown): AuthServiceError {
  const err = (error && typeof error === 'object' ? error : {}) as AuthErrorLike;
  const message = typeof err.message === 'string' ? err.message : '';
  const code = typeof err.code === 'string' ? err.code : '';
  const status = typeof err.status === 'number' ? err.status : undefined;

  if (status === 429 || code === 'over_request_rate_limit') {
    return new AuthServiceError('RATE_LIMITED');
  }

  if (code === 'user_banned' || /banned/i.test(message)) {
    return new AuthServiceError('FORBIDDEN', INACTIVE_ACCOUNT_MESSAGE);
  }

  if (
    code === 'invalid_credentials' ||
    /invalid login credentials/i.test(message) ||
    status === 400
  ) {
    return new AuthServiceError('UNAUTHORIZED', INVALID_CREDENTIALS_MESSAGE);
  }

  return new AuthServiceError('INTERNAL_ERROR');
}

async function clearLocalSessionSafely(supabase: SupabaseClient): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Bỏ qua lỗi phụ khi dọn session để giữ nguyên lỗi nghiệp vụ chính
  }
}

/**
 * Đăng nhập qua Supabase Auth và đối chiếu hồ sơ `profiles` (`is_active`, `role`).
 * Nếu hồ sơ bị khóa/thiếu hoặc truy vấn lỗi, dọn ngay session cục bộ để không lưu cookie.
 */
export async function signInWithEmailPassword(
  supabase: SupabaseClient,
  input: LoginInput
): Promise<LoginResult> {
  const { data, error: authError } = await supabase.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });

  if (authError) {
    throw mapSignInAuthError(authError);
  }

  if (!data?.user) {
    throw new AuthServiceError('UNAUTHORIZED', INVALID_CREDENTIALS_MESSAGE);
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role, is_active')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileError) {
    await clearLocalSessionSafely(supabase);
    throw new AuthServiceError('INTERNAL_ERROR');
  }

  if (!profile || profile.is_active !== true || !isUserRole(profile.role)) {
    await clearLocalSessionSafely(supabase);
    throw new AuthServiceError('FORBIDDEN', INACTIVE_ACCOUNT_MESSAGE);
  }

  const user: SessionUser = {
    id: profile.id,
    email: data.user.email ?? input.email,
    fullName: profile.full_name,
    role: profile.role,
    isActive: true,
  };

  return {
    user,
    redirectTo: resolvePostLoginRedirect(user.role, input.next),
  };
}

/**
 * Đăng xuất phiên hiện tại trên thiết bị (`scope: 'local'`), an toàn idempotent khi không còn phiên.
 */
export async function signOutCurrentSession(
  supabase: SupabaseClient
): Promise<LogoutResult> {
  const { error } = await supabase.auth.signOut({ scope: 'local' });

  if (error) {
    const err = error as AuthErrorLike;
    if (
      err.name === 'AuthSessionMissingError' ||
      err.status === 400 ||
      err.status === 401 ||
      err.status === 403
    ) {
      return { loggedOut: true };
    }
    throw new AuthServiceError('INTERNAL_ERROR');
  }

  return { loggedOut: true };
}
