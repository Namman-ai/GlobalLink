import Link from 'next/link';

export default function ForbiddenPage() {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <p className="text-sm font-semibold uppercase tracking-wide text-red-600">
        403 · Không có quyền truy cập
      </p>
      <h2 className="mt-2 text-xl font-bold text-slate-900">
        Bạn không có quyền truy cập trang này
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        Tài khoản hiện tại không được phân quyền sử dụng chức năng này theo ma
        trận phân quyền của hệ thống.
      </p>
      <div className="mt-6">
        <Link
          href="/"
          className="inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Về trang chủ
        </Link>
      </div>
    </div>
  );
}
