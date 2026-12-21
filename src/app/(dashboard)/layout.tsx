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
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="glass-content glass-lift w-full max-w-md space-y-4 rounded-3xl p-6">
          <AlertBanner
            variant="error"
            title="Lỗi xác thực phiên"
            message={access.message}
          />
          <div className="flex flex-wrap gap-2">
            <Link
              href="/login"
              className="inline-flex items-center rounded-full bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-colors hover:bg-[var(--primary-hover)]"
            >
              Đăng nhập lại
            </Link>
            <Link
              href="/"
              className="inline-flex items-center rounded-full border border-[var(--border)] bg-white/75 px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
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
