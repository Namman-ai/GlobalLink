'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';

type Role = 'admin' | 'academic' | 'advisor' | 'cashier';
interface Account {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}
interface ApiEnvelope<T> { data?: T; error?: { message?: string } }

const roleLabels: Record<Role, string> = {
  admin: 'Admin', academic: 'Đào tạo', advisor: 'Tư vấn', cashier: 'Thu ngân',
};

export default function AdminAccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ email: '', password: '', fullName: '', role: 'academic' as Role });

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/admin/accounts?page=1&pageSize=100&search=${encodeURIComponent(search)}`, { cache: 'no-store' });
      const result = await response.json() as ApiEnvelope<{ items: Account[] }>;
      if (!response.ok || !result.data) throw new Error(result.error?.message ?? 'Không tải được danh sách tài khoản.');
      setAccounts(result.data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { void loadAccounts(); }, [loadAccounts]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/admin/accounts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      const result = await response.json() as ApiEnvelope<Account>;
      if (!response.ok) throw new Error(result.error?.message ?? 'Không tạo được tài khoản.');
      setNotice('Đã tạo tài khoản.');
      setForm({ email: '', password: '', fullName: '', role: 'academic' });
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally { setSaving(false); }
  }

  async function toggleAccount(account: Account) {
    setError(''); setNotice('');
    try {
      const response = await fetch(`/api/admin/accounts/${account.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !account.isActive }),
      });
      const result = await response.json() as ApiEnvelope<{ isActive: boolean }>;
      if (!response.ok) throw new Error(result.error?.message ?? 'Không cập nhật được trạng thái.');
      setNotice(`Đã ${account.isActive ? 'khóa' : 'mở khóa'} tài khoản ${account.email}.`);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-bold text-slate-900">Quản lý Tài khoản và Vai trò (SC02)</h2>
        <p className="mt-1 text-sm text-slate-600">Tạo tài khoản nội bộ, gán một vai trò và khóa hoặc mở khóa tài khoản.</p>
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</p>}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold text-slate-900">Tạo tài khoản</h3>
        <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">Họ và tên
            <input required maxLength={150} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="block text-sm font-medium text-slate-700">Email
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="block text-sm font-medium text-slate-700">Mật khẩu tạm (ít nhất 8 ký tự)
            <input required minLength={8} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="block text-sm font-medium text-slate-700">Vai trò
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2">
              {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <div className="md:col-span-2"><button disabled={saving} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Đang tạo...' : 'Tạo tài khoản'}</button></div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-lg font-semibold text-slate-900">Danh sách tài khoản</h3>
          <input aria-label="Tìm theo họ tên" placeholder="Tìm theo họ tên..." value={search} onChange={(e) => setSearch(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        {loading ? <p className="text-sm text-slate-500">Đang tải...</p> : accounts.length === 0 ? <p className="text-sm text-slate-500">Không có tài khoản phù hợp.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm">
            <thead><tr className="border-b border-slate-200 text-slate-500"><th className="px-3 py-2">Họ và tên</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Vai trò</th><th className="px-3 py-2">Trạng thái</th><th className="px-3 py-2">Thao tác</th></tr></thead>
            <tbody>{accounts.map((account) => <tr key={account.id} className="border-b border-slate-100">
              <td className="px-3 py-3">{account.fullName}</td><td className="px-3 py-3">{account.email}</td><td className="px-3 py-3">{roleLabels[account.role]}</td>
              <td className="px-3 py-3">{account.isActive ? 'Đang hoạt động' : 'Đã khóa'}</td>
              <td className="px-3 py-3"><button onClick={() => void toggleAccount(account)} className="font-medium text-blue-700 hover:underline">{account.isActive ? 'Khóa' : 'Mở khóa'}</button></td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
