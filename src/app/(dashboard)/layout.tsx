import type { ReactNode } from 'react';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';

export default function DashboardLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar role="admin" />
      <div className="flex flex-1 flex-col">
        <Header userName="Quản trị viên" role="admin" />
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
