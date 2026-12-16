import Link from 'next/link';

export default function PaymentsPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Danh sách Phiếu thu đã lập
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Tra cứu các phiếu thu học phí đã ghi nhận (phiếu thu chỉ thêm, không
            sửa hoặc xóa).
          </p>
        </div>
        <Link
          href="/payments/new"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Lập phiếu thu mới
        </Link>
      </div>
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">
        Danh sách phiếu thu đã lập (Placeholder) — Sẵn sàng kết nối{' '}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
          GET /api/payments
        </code>
        .
      </div>
    </div>
  );
}
