'use client';

import { createContext, use, useState, type ReactNode } from 'react';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import type { SessionUser } from '@/lib/auth/session';

const DashboardSessionContext = createContext<SessionUser | null>(null);

export function useDashboardSession(): SessionUser {
  const session = use(DashboardSessionContext);
  if (!session) {
    throw new Error(
      'useDashboardSession chỉ được sử dụng bên trong DashboardShell'
    );
  }
  return session;
}

interface DashboardShellProps {
  session: SessionUser;
  children: ReactNode;
}

export function DashboardShell({ session, children }: DashboardShellProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <DashboardSessionContext value={session}>
      <div className="flex min-h-screen bg-slate-50">
        <a
          href="#dashboard-main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-blue-600 focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
        >
          Chuyển tới nội dung chính
        </a>

        <Sidebar
          role={session.role}
          mobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <Header
            key={session.id}
            userName={session.fullName}
            userEmail={session.email}
            role={session.role}
            onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          />
          <main
            id="dashboard-main-content"
            className="min-w-0 flex-1 p-4 sm:p-6"
          >
            {children}
          </main>
        </div>
      </div>
    </DashboardSessionContext>
  );
}
