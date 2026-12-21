'use client';

import Link from 'next/link';
import { ArrowLeft, Home, ShieldAlert } from 'lucide-react';
import { useDashboardSession } from '@/components/layout/DashboardShell';
import { DEFAULT_ROUTE_BY_ROLE, ROLE_LABELS } from '@/lib/auth/permissions';

export function ForbiddenView() {
  const session = useDashboardSession();
  const homeRoute = DEFAULT_ROUTE_BY_ROLE[session.role];

  return (
    <div className="glass-content glass-lift mx-auto mt-8 max-w-lg rounded-3xl p-6 text-center sm:p-8">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#9d373d]/10 text-[var(--danger)]">
        <ShieldAlert className="h-7 w-7" />
      </div>

      <p className="text-xs font-bold uppercase tracking-wider text-[var(--danger)]">
        403 · Không có quyền truy cập
      </p>
      <h2 className="mt-2 text-xl font-extrabold tracking-[-0.02em] text-[var(--foreground)]">
        Bạn không có quyền truy cập trang này
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
        Tài khoản <span className="font-semibold text-[var(--foreground)]">{session.fullName}</span>{' '}
        (vai trò{' '}
        <span className="font-semibold text-[var(--foreground)]">
          {ROLE_LABELS[session.role]}
        </span>
        ) không được phân quyền sử dụng chức năng này theo ma trận phân quyền
        của hệ thống.
      </p>

      <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
        <Link
          href={homeRoute}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Về trang làm việc của bạn</span>
        </Link>
        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-white/75 px-5 py-2.5 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
        >
          <Home className="h-4 w-4" />
          <span>Về trang chủ</span>
        </Link>
      </div>
    </div>
  );
}
