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
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <Link
          href={homeRoute}
          onClick={onNavigate}
          className="flex items-center gap-2.5"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
            GL
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">Global Link</p>
            <p className="text-xs text-slate-500">English Center</p>
          </div>
        </Link>

        {showCloseButton && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng menu điều hướng"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="border-b border-slate-100 px-5 py-3">
        <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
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
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <Home className="h-4 w-4 shrink-0 text-slate-400" />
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
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col">
        <SidebarContent role={role} />
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
        >
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => onCloseMobile?.()}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col border-r border-slate-200 bg-white shadow-xl">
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
