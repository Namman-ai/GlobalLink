'use client';

import Link from 'next/link';
import { ArrowLeft, Home, ShieldAlert } from 'lucide-react';
import { useDashboardSession } from '@/components/layout/DashboardShell';
import { DEFAULT_ROUTE_BY_ROLE, ROLE_LABELS } from '@/lib/auth/permissions';

export function ForbiddenView() {
  const session = useDashboardSession();
  const homeRoute = DEFAULT_ROUTE_BY_ROLE[session.role];

  return (
    <div className="mx-auto mt-6 max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
        <ShieldAlert className="h-6 w-6" />
      </div>

      <p className="text-xs font-semibold uppercase tracking-wide text-red-600">
        403 · Không có quyền truy cập
      </p>
      <h2 className="mt-2 text-xl font-bold text-slate-900">
        Bạn không có quyền truy cập trang này
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        Tài khoản <span className="font-semibold text-slate-900">{session.fullName}</span>{' '}
        (vai trò{' '}
        <span className="font-semibold text-slate-900">
          {ROLE_LABELS[session.role]}
        </span>
        ) không được phân quyền sử dụng chức năng này theo ma trận phân quyền
        của hệ thống.
      </p>

      <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
        <Link
          href={homeRoute}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Về trang làm việc của bạn</span>
        </Link>
        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          <Home className="h-4 w-4" />
          <span>Về trang chủ</span>
        </Link>
      </div>
    </div>
  );
}
