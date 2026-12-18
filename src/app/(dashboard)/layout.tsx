import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AlertBanner } from '@/components/ui';
import { resolveDashboardAccess, resolveSession } from '@/lib/auth/session';

export const instant = false;

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    redirect('/login');
  }

  let resolution;
  try {
    resolution = await resolveSession();
  } catch {
    resolution = { status: 'error' as const, error: new Error('SESSION_ERROR') };
  }

  const access = resolveDashboardAccess(resolution);

  if (access.status === 'redirect') {
    redirect(access.destination);
  }

  if (access.status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <AlertBanner
            variant="error"
            title="Lỗi xác thực phiên"
            message={access.message}
          />
          <div className="flex flex-wrap gap-2">
            <Link
              href="/login"
              className="inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Đăng nhập lại
            </Link>
            <Link
              href="/"
              className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <DashboardShell session={access.session}>{children}</DashboardShell>;
}
