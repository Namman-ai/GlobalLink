import Link from 'next/link';

export default function PublicConsultationPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Gửi yêu cầu tư vấn (SC13)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Để lại họ tên, thông tin liên hệ và nội dung cần tư vấn để nhân viên
            Global Link liên hệ lại.
          </p>
        </div>

        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-500">
          Biểu mẫu yêu cầu tư vấn (Placeholder) — Sẵn sàng kết nối{' '}
          <code className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-700">
            POST /api/consultations
          </code>{' '}
          kèm trường xác nhận đồng ý liên hệ lại và trường ẩn chống bot.
        </div>

        <div>
          <Link
            href="/"
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            ← Quay lại trang chủ
          </Link>
        </div>
      </div>
    </main>
  );
}
