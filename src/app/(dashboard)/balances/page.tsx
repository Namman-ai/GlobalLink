export default function BalancesPage() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">
          Tra cứu Công nợ (SC10)
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Theo dõi số phải thu, đã thu và số còn nợ theo học viên và từng lượt
          đăng ký.
        </p>
      </div>
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">
        Module Tra cứu công nợ (Placeholder) — Sẵn sàng kết nối{' '}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
          GET /api/balances
        </code>{' '}
        (đọc view <code className="rounded bg-slate-100 px-1.5 py-0.5">enrollment_balances</code>).
      </div>
    </div>
  );
}
