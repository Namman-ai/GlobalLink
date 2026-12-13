export default function PaymentsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Quản lý Thanh toán</h2>
        <p className="mt-1 text-sm text-slate-600">
          Thu học phí, xuất phiếu thu, đối soát công nợ và lịch sử giao dịch.
        </p>
      </div>
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">
        Module Thanh toán (Placeholder) — Sẵn sàng triển khai CRUD với{' '}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
          /api/payments
        </code>
        .
      </div>
    </div>
  );
}
