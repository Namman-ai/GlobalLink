'use client';

import { usePathname } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';
import { Loader2, LogOut, Menu } from 'lucide-react';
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
    <header className="glass-decorative sticky top-0 z-30 shrink-0 rounded-none border-x-0 border-t-0 lg:top-4 lg:rounded-2xl lg:border">
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Mở menu điều hướng"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-white/70 text-[var(--foreground)]/80 transition-colors hover:bg-white hover:text-[var(--foreground)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}

          <nav
            aria-label="Đường dẫn trang"
            className="flex min-w-0 items-center gap-2 text-sm"
          >
            <span className="truncate text-[var(--muted-foreground)]">
              {breadcrumb.section}
            </span>
            <span aria-hidden="true" className="text-[var(--muted-foreground)]/60">
              /
            </span>
            <span className="truncate font-semibold text-[var(--foreground)]">
              {breadcrumb.title}
            </span>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <span
              title={userEmail || undefined}
              className="hidden max-w-[180px] truncate text-sm font-medium text-[var(--foreground)] sm:inline"
            >
              {userName}
            </span>
            <span className="whitespace-nowrap rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)] sm:text-xs">
              {ROLE_LABELS[role]}
            </span>
          </div>

          <span
            aria-hidden="true"
            className="hidden h-4 w-px bg-[var(--border)] sm:block"
          />

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            aria-label={isLoggingOut ? 'Đang đăng xuất' : 'Đăng xuất'}
            title="Đăng xuất"
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/75 hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-60 sm:px-3"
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
          className="border-t border-[#9d373d]/20 bg-[#9d373d]/10 px-4 py-1.5 text-xs font-medium text-[#6f2328] sm:px-5 lg:rounded-b-2xl"
        >
          {logoutError}
        </div>
      )}
    </header>
  );
}
