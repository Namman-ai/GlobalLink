import { NextResponse, type NextRequest } from 'next/server';

/**
 * Proxy bảo vệ điều hướng các trang nội bộ theo chuẩn Next.js 16 (`src/proxy.ts`).
 * TODO: Kiểm tra cookie phiên Supabase, đọc vai trò từ `profiles` và đối chiếu với
 * `canAccessRoute(role, pathname)` trong `@/lib/auth/permissions` để chuyển hướng
 * `/login` (khi chưa có phiên) hoặc `/forbidden` (khi không đủ quyền).
 */
export function proxy(_request: NextRequest) {
  void _request;
  return NextResponse.next();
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
