'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Loader2, LogOut, UserCircle } from 'lucide-react';
import { ROLE_LABELS } from '@/lib/auth/permissions';
import type { UserRole } from '@/types/database';

interface HeaderProps {
  userName?: string;
  role?: UserRole;
}

export function Header({
  userName = 'Quản trị viên',
  role = 'admin',
}: HeaderProps) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  async function handleLogout() {
    if (isLoggingOut) {
      return;
    }

    setLogoutError(null);
    setIsLoggingOut(true);

    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
      });

      if (!response.ok) {
        setLogoutError('Không thể đăng xuất, vui lòng thử lại');
        setIsLoggingOut(false);
        return;
      }

      router.replace('/login');
      router.refresh();
    } catch {
      setLogoutError('Không thể đăng xuất, vui lòng thử lại');
      setIsLoggingOut(false);
    }
  }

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
            {ROLE_LABELS[role]}
          </span>
        </div>

        {logoutError && (
          <span role="alert" className="text-xs text-red-600">
            {logoutError}
          </span>
        )}

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoggingOut ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Đang đăng xuất...</span>
            </>
          ) : (
            <>
              <LogOut className="h-3.5 w-3.5" />
              <span>Đăng xuất</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
