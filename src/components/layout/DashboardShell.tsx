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
      <div className="flex min-h-screen lg:gap-4 lg:p-4">
        <a
          href="#dashboard-main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-[var(--primary)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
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
            className="min-w-0 flex-1 px-4 pt-4 pb-8 sm:px-6 lg:px-2 lg:pt-5"
          >
            {children}
          </main>
        </div>
      </div>
    </DashboardSessionContext>
  );
}
