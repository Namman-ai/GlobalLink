import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { canAccessRoute, isUserRole } from '@/lib/auth/permissions';

export type ProxyDecision =
  | { action: 'allow' }
  | { action: 'redirect'; destination: string };

export function buildLoginRedirect(pathname: string, search = ''): string {
  if (pathname === '/forbidden') {
    return '/login';
  }
  const nextTarget = `${pathname}${search}`;
  return `/login?next=${encodeURIComponent(nextTarget)}`;
}

/**
 * Đánh giá quyền điều hướng cho trang nội bộ dựa trên phiên Supabase và bảng `profiles`.
 * Tách riêng để kiểm thử đơn vị độc lập với Next.js runtime.
 */
export async function resolveProxyDecision(
  pathname: string,
  search: string,
  supabase: SupabaseClient
): Promise<ProxyDecision> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      action: 'redirect',
      destination: buildLoginRedirect(pathname, search),
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.is_active !== true ||
    !isUserRole(profile.role)
  ) {
    return {
      action: 'redirect',
      destination: '/login?error=inactive',
    };
  }

  if (!canAccessRoute(profile.role, pathname)) {
    return {
      action: 'redirect',
      destination: '/forbidden',
    };
  }

  return { action: 'allow' };
}

/**
 * Proxy bảo vệ điều hướng các trang nội bộ theo chuẩn Next.js 16 (`src/proxy.ts`).
 */
export async function proxy(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.redirect(
      new URL(
        buildLoginRedirect(request.nextUrl.pathname, request.nextUrl.search),
        request.url
      )
    );
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const decision = await resolveProxyDecision(
    request.nextUrl.pathname,
    request.nextUrl.search,
    supabase
  );

  if (decision.action === 'redirect') {
    const redirectResponse = NextResponse.redirect(
      new URL(decision.destination, request.url)
    );
    for (const cookie of supabaseResponse.cookies.getAll()) {
      redirectResponse.cookies.set(cookie);
    }
    return redirectResponse;
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/courses/:path*',
    '/teachers/:path*',
    '/classes/:path*',
    '/students/:path*',
    '/enrollments/:path*',
    '/payments/:path*',
    '/balances/:path*',
    '/consultations/:path*',
    '/forbidden',
  ],
};
