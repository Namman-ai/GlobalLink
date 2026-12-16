export default function AdminAccountsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">
          Quản lý Tài khoản và Vai trò (SC02)
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Tạo tài khoản nội bộ, gán vai trò duy nhất và khóa hoặc mở khóa tài
          khoản.
        </p>
      </div>
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">
        Module Quản trị tài khoản (Placeholder) — Sẵn sàng kết nối{' '}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
          /api/admin/accounts
        </code>
        .
      </div>
    </div>
  );
}
