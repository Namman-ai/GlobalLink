'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  CreditCard,
  GraduationCap,
  MessageSquareMore,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { UserRole } from '@/types/database';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/courses',
    label: 'Khóa học',
    icon: BookOpen,
    roles: ['admin', 'consultant', 'teacher'],
  },
  {
    href: '/teachers',
    label: 'Giảng viên',
    icon: GraduationCap,
    roles: ['admin'],
  },
  {
    href: '/classes',
    label: 'Lớp học',
    icon: CalendarDays,
    roles: ['admin', 'consultant', 'teacher'],
  },
  {
    href: '/students',
    label: 'Học viên',
    icon: Users,
    roles: ['admin', 'consultant', 'cashier', 'teacher'],
  },
  {
    href: '/enrollments',
    label: 'Ghi danh',
    icon: ClipboardList,
    roles: ['admin', 'consultant', 'cashier'],
  },
  {
    href: '/payments',
    label: 'Thanh toán',
    icon: CreditCard,
    roles: ['admin', 'cashier'],
  },
  {
    href: '/consultations',
    label: 'Tư vấn',
    icon: MessageSquareMore,
    roles: ['admin', 'consultant'],
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Quản trị viên',
  consultant: 'Tư vấn viên',
  cashier: 'Thu ngân',
  teacher: 'Giảng viên',
};

interface SidebarProps {
  role?: UserRole;
}

export function Sidebar({ role = 'admin' }: SidebarProps) {
  const pathname = usePathname();
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(role));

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
          const Icon = item.icon;
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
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
