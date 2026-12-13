import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Global Link | Hệ thống quản lý trung tâm tiếng Anh & AI Tư vấn',
  description:
    'Nền tảng quản lý học vụ, học phí, tuyển sinh và trợ lý AI tư vấn khóa học tiếng Anh tại Global Link.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
