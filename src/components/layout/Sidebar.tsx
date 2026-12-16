'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  ClipboardPlus,
  CreditCard,
  GraduationCap,
  MessageSquareMore,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import {
  ROLE_LABELS,
  getNavItemsForRole,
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
  balances: Wallet,
  consultations: MessageSquareMore,
};

interface SidebarProps {
  role?: UserRole;
}

export function Sidebar({ role = 'admin' }: SidebarProps) {
  const pathname = usePathname();
  const visibleItems = getNavItemsForRole(role);

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
            GL
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">Global Link</p>
            <p className="text-xs text-slate-500">English Center</p>
          </div>
        </Link>
      </div>

      <div className="border-b border-slate-100 px-5 py-3">
        <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
          Vai trò: {ROLE_LABELS[role]}
        </span>
      </div>

      <nav className="flex-1 space-y-1 p-3" aria-label="Điều hướng chính">
        {visibleItems.map((item) => {
          const Icon = NAV_ICONS[item.key];
          const hasMoreSpecificMatch = visibleItems.some(
            (other) =>
              other.href !== item.href &&
              other.href.startsWith(`${item.href}/`) &&
              (pathname === other.href || pathname.startsWith(`${other.href}/`))
          );
          const isActive =
            !hasMoreSpecificMatch &&
            (pathname === item.href || pathname.startsWith(`${item.href}/`));

          return (
            <Link
              key={item.key}
              href={item.href}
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
    </aside>
  );
}
