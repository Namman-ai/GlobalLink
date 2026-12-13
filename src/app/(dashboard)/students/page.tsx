export default function StudentsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Quản lý Học viên</h2>
        <p className="mt-1 text-sm text-slate-600">
          Hồ sơ học viên, thông tin phụ huynh và trình độ tiếng Anh đầu vào.
        </p>
      </div>
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">
        Module Học viên (Placeholder) — Sẵn sàng triển khai CRUD với{' '}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
          /api/students
        </code>
        .
      </div>
    </div>
  );
}
