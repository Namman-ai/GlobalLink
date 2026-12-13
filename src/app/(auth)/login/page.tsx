'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Lock, Mail } from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(
      'Khung đăng nhập sẵn sàng kết nối Supabase Auth (/api/auth).'
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <Link
            href="/"
            className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-base font-bold text-white"
          >
            GL
          </Link>
          <h1 className="text-xl font-bold text-slate-900">
            Đăng nhập Global Link
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Dành cho quản trị viên, tư vấn viên, thu ngân &amp; giảng viên
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@globallink.edu.vn"
                className="w-full rounded-lg border border-slate-300 py-2.5 pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 py-2.5 pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {message && (
            <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-700">
              {message}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            Đăng nhập
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between text-xs text-slate-500">
          <Link href="/" className="hover:text-blue-600">
            ← Quay lại trang chủ
          </Link>
          <Link href="/courses" className="hover:text-blue-600">
            Xem giao diện quản trị →
          </Link>
        </div>
      </div>
    </div>
  );
}
