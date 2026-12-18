import type { SupabaseClient } from '@supabase/supabase-js';
import type { NextResponse } from 'next/server';
import { mapErrorToResponse } from '@/lib/api/errors';
import { isUserRole } from '@/lib/auth/permissions';
import type { UserRole } from '@/types/database';

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export class AuthError extends Error {
  readonly code: 'UNAUTHORIZED' | 'FORBIDDEN';
  readonly overrideMessage?: string;

  constructor(code: 'UNAUTHORIZED' | 'FORBIDDEN', overrideMessage?: string) {
    super(overrideMessage ?? code);
    this.name = 'AuthError';
    this.code = code;
    this.overrideMessage = overrideMessage;
  }
}

export type SessionResolution =
  | { status: 'authenticated'; session: SessionUser; supabase: SupabaseClient }
  | { status: 'unauthenticated' }
  | { status: 'inactive'; userId: string; email: string }
  | { status: 'error'; error: unknown };

export type ApiAuthResult =
  | { ok: true; session: SessionUser; supabase: SupabaseClient }
  | { ok: false; response: NextResponse };

export const INACTIVE_ACCOUNT_MESSAGE =
  'Tài khoản đã bị khóa hoặc chưa được kích hoạt';

/**
 * Phân giải phiên đăng nhập từ Supabase Auth và hồ sơ `profiles` hiện tại.
 * Phân biệt rõ chưa đăng nhập (`unauthenticated`), tài khoản bị khóa/thiếu hồ sơ (`inactive`),
 * lỗi hệ thống (`error`) và phiên hợp lệ (`authenticated`).
 */
export async function resolveSession(
  supabaseClient?: SupabaseClient
): Promise<SessionResolution> {
  let supabase = supabaseClient;
  if (!supabase) {
    const { createClient } = await import('@/lib/supabase/server');
    supabase = await createClient();
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { status: 'unauthenticated' };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    return { status: 'error', error: profileError };
  }

  if (!profile || profile.is_active !== true || !isUserRole(profile.role)) {
    return {
      status: 'inactive',
      userId: user.id,
      email: user.email ?? '',
    };
  }

  return {
    status: 'authenticated',
    session: {
      id: profile.id,
      email: user.email ?? '',
      fullName: profile.full_name,
      role: profile.role,
      isActive: true,
    },
    supabase,
  };
}

/**
 * Lấy thông tin phiên đăng nhập và hồ sơ `profiles` hiện tại từ Supabase Server Client.
 * Trả về `null` khi chưa đăng nhập, tài khoản bị khóa hoặc chưa có hồ sơ hợp lệ.
 */
export async function getCurrentSession(
  supabaseClient?: SupabaseClient
): Promise<SessionUser | null> {
  const resolution = await resolveSession(supabaseClient);
  return resolution.status === 'authenticated' ? resolution.session : null;
}

/**
 * Bắt buộc có phiên hợp lệ và `isActive = true`, nếu không ném `AuthError('UNAUTHORIZED' | 'FORBIDDEN')`.
 */
export async function requireSession(
  supabaseClient?: SupabaseClient
): Promise<SessionUser> {
  const resolution = await resolveSession(supabaseClient);

  switch (resolution.status) {
    case 'unauthenticated':
      throw new AuthError('UNAUTHORIZED');
    case 'inactive':
      throw new AuthError('FORBIDDEN', INACTIVE_ACCOUNT_MESSAGE);
    case 'error':
      throw new Error('INTERNAL_ERROR');
    case 'authenticated':
      return resolution.session;
  }
}

/**
 * Kiểm tra phiên hiện tại có thuộc danh sách vai trò được phép hay không.
 */
export async function requireRole(
  allowedRoles: readonly UserRole[],
  supabaseClient?: SupabaseClient
): Promise<SessionUser> {
  const session = await requireSession(supabaseClient);
  if (!allowedRoles.includes(session.role)) {
    throw new AuthError('FORBIDDEN');
  }
  return session;
}

/**
 * Hàm guard chuẩn cho Route Handlers: trả về `{ ok: true, session, supabase }`
 * hoặc `{ ok: false, response }` với mã lỗi 401/403/500 theo ERROR_CATALOG.
 */
export async function authorizeApiRequest(
  allowedRoles?: readonly UserRole[],
  supabaseClient?: SupabaseClient
): Promise<ApiAuthResult> {
  const resolution = await resolveSession(supabaseClient);

  if (resolution.status === 'unauthenticated') {
    return {
      ok: false,
      response: mapErrorToResponse('UNAUTHORIZED'),
    };
  }

  if (resolution.status === 'inactive') {
    return {
      ok: false,
      response: mapErrorToResponse('FORBIDDEN', INACTIVE_ACCOUNT_MESSAGE),
    };
  }

  if (resolution.status === 'error') {
    return {
      ok: false,
      response: mapErrorToResponse('INTERNAL_ERROR'),
    };
  }

  if (allowedRoles && !allowedRoles.includes(resolution.session.role)) {
    return {
      ok: false,
      response: mapErrorToResponse('FORBIDDEN'),
    };
  }

  return {
    ok: true,
    session: resolution.session,
    supabase: resolution.supabase,
  };
}

export type DashboardAccessDecision =
  | { status: 'allow'; session: SessionUser }
  | { status: 'redirect'; destination: '/login' | '/login?error=inactive' }
  | { status: 'error'; message: string };

/**
 * Chuyển kết quả phân giải phiên thành quyết định hiển thị của `(dashboard)/layout.tsx`.
 * Tách riêng thành hàm thuần để kiểm thử đơn vị độc lập.
 */
export function resolveDashboardAccess(
  resolution: SessionResolution
): DashboardAccessDecision {
  switch (resolution.status) {
    case 'authenticated':
      return { status: 'allow', session: resolution.session };
    case 'unauthenticated':
      return { status: 'redirect', destination: '/login' };
    case 'inactive':
      return { status: 'redirect', destination: '/login?error=inactive' };
    case 'error':
      return {
        status: 'error',
        message: 'Không thể xác thực phiên đăng nhập lúc này. Vui lòng thử lại.',
      };
  }
}
