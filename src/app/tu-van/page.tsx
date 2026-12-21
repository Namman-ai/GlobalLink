import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, PhoneCall, ShieldCheck } from 'lucide-react';
import { ChatWidget } from '@/components/chat/ChatWidget';
import { PublicConsultationForm } from '@/components/consultations/PublicConsultationForm';

export const metadata: Metadata = {
  title: 'Liên hệ tư vấn | Global Link',
  description:
    'Gửi yêu cầu tư vấn khóa học, lịch khai giảng và học phí tại Trung tâm Anh ngữ Global Link.',
};

export default function PublicConsultationPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 bg-[#e0e4ec]/75 backdrop-blur-md lg:static lg:bg-transparent lg:backdrop-blur-none">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 sm:h-20 sm:flex-nowrap sm:px-6 sm:py-0">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[var(--primary)] text-base font-extrabold text-white shadow-[0_8px_18px_var(--primary-soft)]">
              GL
            </span>
            <span className="whitespace-nowrap text-base font-extrabold tracking-[-0.03em] text-[var(--foreground)] sm:text-xl">
              Global Link
            </span>
          </Link>

          <nav className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/"
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--foreground)]/80 transition-colors hover:bg-white/65 hover:text-[var(--foreground)] sm:px-4 sm:py-2 sm:text-sm"
            >
              Trang chủ
            </Link>
            <Link
              href="/tu-van"
              aria-current="page"
              className="hidden whitespace-nowrap rounded-full bg-[var(--primary-soft)] px-4 py-2 text-sm font-semibold text-[var(--primary)] sm:inline-flex"
            >
              Tư vấn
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1f3a68]/20 bg-[#1f3a68]/10 px-3.5 py-1 text-xs font-semibold text-[var(--primary)]">
                <PhoneCall className="h-3.5 w-3.5" />
                Hỗ trợ tuyển sinh
              </span>
              <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-[var(--foreground)] sm:text-4xl">
                Liên hệ tư vấn
              </h1>
              <p className="text-base leading-relaxed text-[var(--muted-foreground)]">
                Nhân viên Global Link sẽ liên hệ lại theo số điện thoại hoặc
                email bạn cung cấp để hỗ trợ chọn lớp phù hợp.
              </p>
            </div>

            <div className="space-y-4 border-t border-[var(--border)] pt-5">
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-[var(--foreground)]">
                  Bạn chưa chọn khóa học?
                </h2>
                <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
                  Bạn vẫn có thể gửi câu hỏi để nhân viên tư vấn lộ trình học
                  tiếng Anh giao tiếp, thiếu nhi, IELTS hoặc TOEIC theo mục tiêu
                  của bạn.
                </p>
              </div>

              <div className="glass-decorative rounded-2xl p-4 text-sm text-[var(--muted-foreground)]">
                <p className="font-bold text-[var(--foreground)]">
                  Gợi ý nội dung nên chia sẻ
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>Mục tiêu học hoặc chứng chỉ quan tâm</li>
                  <li>Trình độ hiện tại hoặc độ tuổi người học</li>
                  <li>Khung giờ học mong muốn (buổi tối, cuối tuần...)</li>
                </ul>
              </div>

              <div>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--primary)] transition-colors hover:bg-white/60 hover:text-[var(--primary-hover)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Quay lại trang chủ</span>
                </Link>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <PublicConsultationForm />
          </div>
        </div>

        <p className="mt-8 flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--primary)]/70" />
          <span>
            Trung tâm chỉ liên hệ để tư vấn. Bạn chưa đăng ký lớp hay giữ chỗ.
          </span>
        </p>
      </main>

      <footer className="border-t border-[var(--border)]/70 bg-transparent">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 pt-6 pb-20 text-xs text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pb-6">
          <p>© 2026 Global Link · Trung tâm Anh ngữ Global Link</p>
          <div className="flex items-center gap-4 font-semibold text-[var(--foreground)]/80">
            <Link href="/" className="hover:text-[var(--primary)] hover:underline">
              Trang chủ
            </Link>
            <Link href="/login" className="hover:text-[var(--primary)] hover:underline">
              Đăng nhập nội bộ
            </Link>
          </div>
        </div>
      </footer>

      <ChatWidget />
    </div>
  );
}
