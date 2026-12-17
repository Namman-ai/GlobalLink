import Link from 'next/link';

export default function NewEnrollmentPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Đăng ký lớp học (SC07)
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Chọn học viên, chọn lớp đang tuyển sinh, nhập mức giảm (0–50%) và
            xác nhận đăng ký.
          </p>
        </div>
        <Link
          href="/enrollments"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Danh sách đăng ký
        </Link>
      </div>

      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">
        Luồng đăng ký lớp 3 bước (Placeholder) — Sẵn sàng kết nối{' '}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
          POST /api/enrollments
        </code>{' '}
        (gọi RPC <code className="rounded bg-slate-100 px-1.5 py-0.5">create_enrollment</code>).
      </div>
    </div>
  );
}
