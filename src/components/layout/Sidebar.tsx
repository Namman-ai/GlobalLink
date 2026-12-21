'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  ClipboardPlus,
  CreditCard,
  GraduationCap,
  Home,
  MessageSquareMore,
  ReceiptText,
  ShieldCheck,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  DEFAULT_ROUTE_BY_ROLE,
  ROLE_LABELS,
  getNavItemsForRole,
  isNavItemActive,
  type NavItemKey,
} from '@/lib/auth/permissions';
import type { UserRole } from '@/types/database';

const NAV_ICONS: Record<NavItemKey, LucideIcon> = {
  accounts: ShieldCheck,
  courses: BookOpen,
  teachers: GraduationCap,
  classes: CalendarDays,
  students: Users,
  enrollmentsNew: ClipboardPlus,
  enrollments: ClipboardList,
  paymentsNew: CreditCard,
  payments: ReceiptText,
  balances: Wallet,
  consultations: MessageSquareMore,
};

interface SidebarProps {
  role: UserRole;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

function SidebarContent({
  role,
  onNavigate,
  onCloseMobile,
  showCloseButton = false,
}: {
  role: UserRole;
  onNavigate?: () => void;
  onCloseMobile?: () => void;
  showCloseButton?: boolean;
}) {
  const pathname = usePathname();
  const visibleItems = getNavItemsForRole(role);
  const homeRoute = DEFAULT_ROUTE_BY_ROLE[role];

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-[var(--border)] px-5">
        <Link
          href={homeRoute}
          onClick={onNavigate}
          className="flex items-center gap-2.5"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[var(--primary)] text-base font-extrabold text-white shadow-[0_8px_18px_var(--primary-soft)]">
            GL
          </span>
          <div>
            <p className="text-sm font-extrabold tracking-[-0.03em] text-[var(--foreground)]">
              Global Link
            </p>
            <p className="text-[11px] font-medium text-[var(--muted-foreground)]">
              English Center
            </p>
          </div>
        </Link>

        {showCloseButton && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng menu điều hướng"
            className="rounded-full p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-white/70 hover:text-[var(--foreground)]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="border-b border-[var(--border)]/70 px-5 py-3">
        <span className="inline-flex items-center rounded-full bg-[var(--primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--primary)]">
          Vai trò: {ROLE_LABELS[role]}
        </span>
      </div>

      <nav
        className="flex-1 space-y-1 overflow-y-auto p-3"
        aria-label="Điều hướng chính"
      >
        {visibleItems.map((item) => {
          const Icon = NAV_ICONS[item.key];
          const isActive = isNavItemActive(pathname, item, visibleItems);

          return (
            <Link
              key={item.key}
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-full px-3.5 py-2.5 text-sm transition-all ${
                isActive
                  ? 'bg-[var(--primary)]/12 font-semibold text-[var(--primary)] shadow-[inset_0_0_0_1px_rgba(31,58,104,0.16)]'
                  : 'font-medium text-[var(--foreground)]/72 hover:bg-white/60 hover:text-[var(--foreground)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[var(--border)] p-3">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-full px-3.5 py-2 text-xs font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
        >
          <Home className="h-4 w-4 shrink-0 opacity-75" />
          <span>Về trang chủ công khai</span>
        </Link>
      </div>
    </div>
  );
}

export function Sidebar({
  role,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCloseMobile?.();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:flex lg:flex-col">
        <div className="glass-content sticky top-4 flex h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-3xl">
          <SidebarContent role={role} />
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
        >
          <div
            className="fixed inset-0 bg-[#1a2130]/40 backdrop-blur-xs"
            onClick={() => onCloseMobile?.()}
          />
          <aside className="glass-panel relative z-10 flex w-72 max-w-[82vw] flex-col overflow-hidden rounded-r-3xl">
            <SidebarContent
              role={role}
              showCloseButton
              onCloseMobile={onCloseMobile}
              onNavigate={() => onCloseMobile?.()}
            />
          </aside>
        </div>
      )}
    </>
  );
}
