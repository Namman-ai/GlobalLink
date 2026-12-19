import Link from 'next/link';
import { ArrowRight, BookOpen, GraduationCap, MessageSquareMore } from 'lucide-react';
import { ChatWidget } from '@/components/chat/ChatWidget';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 sm:h-16 sm:flex-nowrap sm:px-6 sm:py-0">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              GL
            </span>
            <span className="whitespace-nowrap text-base font-bold text-slate-900 sm:text-lg">Global Link</span>
          </div>

          <nav className="flex items-center gap-1.5 sm:gap-3">
            <Link
              href="/tu-van"
              className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 sm:px-3 sm:py-2 sm:text-sm"
            >
              Nhận tư vấn
            </Link>
            <Link
              href="/login"
              className="whitespace-nowrap rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 sm:px-4 sm:py-2 sm:text-sm"
            >
              Đăng nhập nội bộ
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 pt-10 pb-24 sm:px-6 sm:py-16 sm:pb-24">
        <div className="max-w-3xl space-y-6">
          <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            Trung tâm Anh ngữ Global Link
          </span>
          <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Hệ thống quản lý trung tâm tiếng Anh &amp; AI Chatbot tư vấn
          </h1>
          <p className="text-lg leading-relaxed text-slate-600">
            Cổng thông tin tuyển sinh, tư vấn lộ trình học tập thông minh cùng
            hệ thống quản trị hợp nhất dành cho quản trị viên, nhân viên học vụ,
            nhân viên tư vấn và thu ngân.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2 sm:gap-4">
            <Link
              href="/tu-van"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
            >
              <span>Gửi yêu cầu tư vấn</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Đăng nhập tài khoản nội bộ
            </Link>
          </div>
        </div>

        <section className="mt-16 grid gap-6 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <BookOpen className="h-7 w-7 text-blue-600" />
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              Chương trình đào tạo chuẩn hóa
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Quản lý khóa học tiếng Anh giao tiếp, thiếu nhi, IELTS và TOEIC
              cùng lịch khai giảng linh hoạt.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <GraduationCap className="h-7 w-7 text-blue-600" />
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              Vận hành học vụ đồng bộ
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Theo dõi lớp học, hồ sơ học viên, ghi danh và thu học phí minh
              bạch theo phân quyền từng vai trò.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <MessageSquareMore className="h-7 w-7 text-blue-600" />
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              Trợ lý AI tư vấn 24/7
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Hỗ trợ phụ huynh và học viên tra cứu khóa học, học phí và đặt
              lịch tư vấn trực tiếp ngay trên trang chủ.
            </p>
          </div>
        </section>
      </main>

      <ChatWidget />
    </div>
  );
}
