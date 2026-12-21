'use client';

import { usePathname } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';
import { Loader2, LogOut, Menu, UserCircle } from 'lucide-react';
import { getPageTitleForPath, ROLE_LABELS } from '@/lib/auth/permissions';
import type { UserRole } from '@/types/database';

interface HeaderProps {
  userName: string;
  userEmail?: string;
  role: UserRole;
  onOpenMobileMenu?: () => void;
}

export function Header({
  userName,
  userEmail,
  role,
  onOpenMobileMenu,
}: HeaderProps) {
  const pathname = usePathname();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const breadcrumb = getPageTitleForPath(pathname, role);

  useLayoutEffect(() => {
    return () => {
      setIsLoggingOut(false);
      setLogoutError(null);
    };
  }, []);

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

      window.location.replace('/login');
    } catch {
      setLogoutError('Không thể đăng xuất, vui lòng thử lại');
      setIsLoggingOut(false);
    }
  }

  return (
    <header className="shrink-0 border-b border-slate-200 bg-white">
      <div className="flex h-16 items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Mở menu điều hướng"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className="truncate">{breadcrumb.section}</span>
            <span aria-hidden="true">/</span>
            <span className="truncate font-medium text-slate-700">
              {breadcrumb.title}
            </span>
          </div>
          <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
            Hệ thống quản lý trung tâm Global Link
          </h1>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <UserCircle className="hidden h-5 w-5 shrink-0 text-slate-400 sm:block" />
          <div className="hidden max-w-[180px] flex-col text-right sm:flex">
            <span className="truncate text-sm font-medium leading-tight text-slate-900">
              {userName}
            </span>
            {userEmail && (
              <span className="hidden truncate text-xs text-slate-500 md:block">
                {userEmail}
              </span>
            )}
          </div>
          <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 sm:px-2.5 sm:text-xs">
            {ROLE_LABELS[role]}
          </span>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          aria-label={isLoggingOut ? 'Đang đăng xuất' : 'Đăng xuất'}
          title="Đăng xuất"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:px-3"
        >
          {isLoggingOut ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span className="hidden sm:inline">Đang đăng xuất...</span>
            </>
          ) : (
            <>
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </>
          )}
        </button>
      </div>
      </div>

      {logoutError && (
        <div
          role="alert"
          className="border-t border-red-200 bg-red-50 px-4 py-1.5 text-xs font-medium text-red-700 sm:px-6"
        >
          {logoutError}
        </div>
      )}
    </header>
  );
}
