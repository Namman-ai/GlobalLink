import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  MessageSquareMore,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { ChatWidget } from '@/components/chat/ChatWidget';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 bg-[#e0e4ec]/75 backdrop-blur-md lg:static lg:bg-transparent lg:backdrop-blur-none">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 sm:h-20 sm:flex-nowrap sm:px-6 sm:py-0">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[var(--primary)] text-base font-extrabold text-white shadow-[0_8px_18px_var(--primary-soft)]">
              GL
            </span>
            <span className="whitespace-nowrap text-base font-extrabold tracking-[-0.03em] text-[var(--foreground)] sm:text-xl">
              Global Link
            </span>
          </div>

          <nav className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/tu-van"
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--foreground)]/80 transition-colors hover:bg-white/65 hover:text-[var(--foreground)] sm:px-4 sm:py-2 sm:text-sm"
            >
              Nhận tư vấn
            </Link>
            <Link
              href="/login"
              className="whitespace-nowrap rounded-full bg-[var(--primary)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)] sm:px-5 sm:py-2 sm:text-sm"
            >
              Đăng nhập nội bộ
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 pt-4 pb-24 sm:px-6 sm:pt-6 sm:pb-24">
        <section className="glass-content glass-lift rounded-3xl p-6 sm:p-10 lg:p-12">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
            <div className="space-y-6 lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1f3a68]/20 bg-[#1f3a68]/10 px-3.5 py-1 text-xs font-semibold text-[var(--primary)]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Trung tâm Anh ngữ Global Link</span>
              </span>

              <h1 className="text-3xl font-extrabold leading-[1.12] tracking-[-0.035em] text-[var(--foreground)] sm:text-5xl">
                Hệ thống quản lý trung tâm tiếng Anh &amp; AI Chatbot tư vấn
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-[var(--muted-foreground)] sm:text-lg">
                Cổng thông tin tuyển sinh, tư vấn lộ trình học tập thông minh
                cùng hệ thống quản trị hợp nhất dành cho quản trị viên,
                nhân viên học vụ, nhân viên tư vấn và thu ngân.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1 sm:gap-3.5">
                <Link
                  href="/tu-van"
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--primary)] px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_22px_var(--primary-soft)] transition-all hover:-translate-y-px hover:bg-[var(--primary-hover)]"
                >
                  <span>Gửi yêu cầu tư vấn</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-white/75 px-6 py-3 text-sm font-semibold text-[var(--foreground)] backdrop-blur-sm transition-all hover:bg-white"
                >
                  Đăng nhập tài khoản nội bộ
                </Link>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
              <div className="glass-decorative flex items-center gap-4 rounded-2xl p-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
                  <Users className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--foreground)]">
                    4 vai trò vận hành
                  </p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Quản trị, học vụ, tư vấn &amp; thu ngân phân quyền rõ ràng
                  </p>
                </div>
              </div>

              <div className="glass-decorative flex items-center gap-4 rounded-2xl p-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1f6e59]/12 text-[var(--success)]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--foreground)]">
                    Dữ liệu minh bạch &amp; bảo mật
                  </p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Kiểm soát truy cập theo RLS và bảo vệ thông tin học viên
                  </p>
                </div>
              </div>

              <div className="glass-decorative flex items-center gap-4 rounded-2xl p-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
                  <MessageSquareMore className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--foreground)]">
                    Hỏi đáp AI tức thì
                  </p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Tra cứu khóa học, học phí và lịch khai giảng mở 24/7
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-5 sm:mt-8 sm:grid-cols-3 sm:gap-6">
          <div className="glass-content rounded-3xl p-6 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <BookOpen className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-base font-bold tracking-[-0.015em] text-[var(--foreground)]">
              Chương trình đào tạo chuẩn hóa
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
              Quản lý khóa học tiếng Anh giao tiếp, thiếu nhi, IELTS và TOEIC
              cùng lịch khai giảng linh hoạt.
            </p>
          </div>

          <div className="glass-content rounded-3xl p-6 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <GraduationCap className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-base font-bold tracking-[-0.015em] text-[var(--foreground)]">
              Vận hành học vụ đồng bộ
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
              Theo dõi lớp học, hồ sơ học viên, ghi danh và thu học phí minh
              bạch theo phân quyền từng vai trò.
            </p>
          </div>

          <div className="glass-content rounded-3xl p-6 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
              <MessageSquareMore className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-base font-bold tracking-[-0.015em] text-[var(--foreground)]">
              Trợ lý AI tư vấn 24/7
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted-foreground)]">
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
