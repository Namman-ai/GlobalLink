'use client';

import Link from 'next/link';
import { LogOut, UserCircle } from 'lucide-react';
import type { UserRole } from '@/types/database';

const ROLE_BADGE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  consultant: 'Consultant',
  cashier: 'Cashier',
  teacher: 'Teacher',
};

interface HeaderProps {
  userName?: string;
  role?: UserRole;
}

export function Header({
  userName = 'Quản trị viên',
  role = 'admin',
}: HeaderProps) {
  return (
    <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
      <div>
        <h1 className="text-base font-semibold text-slate-900">
          Hệ thống quản lý trung tâm Global Link
        </h1>
        <p className="text-xs text-slate-500">
          Quản lý học vụ, học phí &amp; tư vấn tuyển sinh
        </p>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <UserCircle className="h-5 w-5 text-slate-400" />
          <span className="font-medium">{userName}</span>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            {ROLE_BADGE_LABELS[role]}
          </span>
        </div>

        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Đăng xuất</span>
        </Link>
      </div>
    </header>
  );
}
