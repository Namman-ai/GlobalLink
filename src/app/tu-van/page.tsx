'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Send,
  ShieldCheck,
} from 'lucide-react';

interface FieldErrors {
  full_name?: string;
  phone?: string;
  email?: string;
  content?: string;
  consent_to_contact?: string;
}

const PHONE_REGEX = /^(?:\+84|84|0)\d{8,10}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_CONTENT_LENGTH = 1000;

export default function PublicConsultationPage() {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [content, setContent] = useState('');
  const [consentToContact, setConsentToContact] = useState(false);
  const [website, setWebsite] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validateClient(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedName = fullName.trim();
    const normalizedPhone = phone.trim().replace(/[\s.-]/g, '');
    const trimmedEmail = email.trim();
    const trimmedContent = content.trim();

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      errors.full_name = 'Vui lòng nhập họ và tên (từ 2 đến 120 ký tự).';
    }

    if (!normalizedPhone || !PHONE_REGEX.test(normalizedPhone)) {
      errors.phone =
        'Vui lòng nhập số điện thoại hợp lệ (ví dụ: 0901234567 hoặc +84901234567).';
    }

    if (
      trimmedEmail.length > 0 &&
      (trimmedEmail.length > 254 || !EMAIL_REGEX.test(trimmedEmail))
    ) {
      errors.email = 'Địa chỉ email không đúng định dạng.';
    }

    if (trimmedContent.length < 10 || trimmedContent.length > MAX_CONTENT_LENGTH) {
      errors.content = `Vui lòng nhập nội dung cần tư vấn (từ 10 đến ${MAX_CONTENT_LENGTH} ký tự).`;
    }

    if (!consentToContact) {
      errors.consent_to_contact =
        'Bạn cần xác nhận đồng ý để trung tâm Global Link liên hệ lại.';
    }

    return errors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setSubmitError(null);
    const errors = validateClient();
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/consultations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          content: content.trim(),
          consent_to_contact: consentToContact,
          website,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        fieldErrors?: FieldErrors;
      };

      if (!response.ok) {
        if (data.fieldErrors) {
          setFieldErrors(data.fieldErrors);
        }
        setSubmitError(
          data.error ??
            'Không thể gửi yêu cầu tư vấn lúc này. Bạn vui lòng kiểm tra lại thông tin và thử lại.'
        );
        return;
      }

      setSuccessMessage(
        data.message ??
          'Gửi yêu cầu tư vấn thành công! Nhân viên Global Link sẽ liên hệ lại với bạn sớm nhất.'
      );
      setFullName('');
      setPhone('');
      setEmail('');
      setContent('');
      setConsentToContact(false);
      setWebsite('');
      setFieldErrors({});
    } catch {
      setSubmitError(
        'Không thể kết nối máy chủ. Bạn vui lòng kiểm tra mạng và thử lại sau.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              GL
            </span>
            <span className="text-lg font-bold text-slate-900">Global Link</span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Trang chủ</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-slate-900">
              Gửi yêu cầu tư vấn
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Để lại họ tên, thông tin liên hệ và nội dung cần hỗ trợ. Nhân viên
              tư vấn của Trung tâm Anh ngữ Global Link sẽ liên hệ lại sớm nhất.
            </p>
          </div>

          {successMessage ? (
            <div
              role="status"
              className="mt-6 space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-emerald-900"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold">Đã tiếp nhận yêu cầu</p>
                  <p className="text-sm leading-relaxed">{successMessage}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSuccessMessage(null)}
                  className="rounded-lg border border-emerald-300 bg-white px-4 py-2 text-sm font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
                >
                  Gửi yêu cầu khác
                </button>
                <Link
                  href="/"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                >
                  Quay lại trang chủ
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Trường ẩn chống bot (honeypot) */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="website">Website (vui lòng để trống)</label>
                <input
                  id="website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                />
              </div>

              {/* Họ và tên */}
              <div className="space-y-1.5">
                <label
                  htmlFor="full_name"
                  className="block text-sm font-medium text-slate-800"
                >
                  Họ và tên <span className="text-rose-600">*</span>
                </label>
                <input
                  id="full_name"
                  name="full_name"
                  type="text"
                  required
                  maxLength={120}
                  value={fullName}
                  onChange={(event) => {
                    setFullName(event.target.value);
                    if (fieldErrors.full_name) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        full_name: undefined,
                      }));
                    }
                  }}
                  placeholder="Ví dụ: Nguyễn Văn An"
                  aria-invalid={Boolean(fieldErrors.full_name)}
                  aria-describedby={
                    fieldErrors.full_name ? 'full_name-error' : undefined
                  }
                  className={`w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors ${
                    fieldErrors.full_name
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-blue-500'
                  }`}
                />
                {fieldErrors.full_name && (
                  <p id="full_name-error" className="text-xs text-rose-600">
                    {fieldErrors.full_name}
                  </p>
                )}
              </div>

              {/* Số điện thoại & Email */}
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="phone"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Số điện thoại <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    required
                    maxLength={20}
                    value={phone}
                    onChange={(event) => {
                      setPhone(event.target.value);
                      if (fieldErrors.phone) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          phone: undefined,
                        }));
                      }
                    }}
                    placeholder="Ví dụ: 0901234567"
                    aria-invalid={Boolean(fieldErrors.phone)}
                    aria-describedby={
                      fieldErrors.phone ? 'phone-error' : undefined
                    }
                    className={`w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors ${
                      fieldErrors.phone
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-300 focus:border-blue-500'
                    }`}
                  />
                  {fieldErrors.phone && (
                    <p id="phone-error" className="text-xs text-rose-600">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Email{' '}
                    <span className="font-normal text-slate-400">
                      (không bắt buộc)
                    </span>
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    maxLength={254}
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          email: undefined,
                        }));
                      }
                    }}
                    placeholder="Ví dụ: an@example.com"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={
                      fieldErrors.email ? 'email-error' : undefined
                    }
                    className={`w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors ${
                      fieldErrors.email
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-300 focus:border-blue-500'
                    }`}
                  />
                  {fieldErrors.email && (
                    <p id="email-error" className="text-xs text-rose-600">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>
              </div>

              {/* Nội dung cần tư vấn */}
              <div className="space-y-1.5">
                <label
                  htmlFor="content"
                  className="block text-sm font-medium text-slate-800"
                >
                  Nội dung cần tư vấn <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="content"
                  name="content"
                  required
                  rows={4}
                  maxLength={MAX_CONTENT_LENGTH}
                  value={content}
                  onChange={(event) => {
                    setContent(event.target.value);
                    if (fieldErrors.content) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        content: undefined,
                      }));
                    }
                  }}
                  placeholder="Ví dụ: Mình muốn hỏi lịch khai giảng và học phí lớp IELTS Foundation buổi tối..."
                  aria-invalid={Boolean(fieldErrors.content)}
                  aria-describedby={
                    fieldErrors.content ? 'content-error' : undefined
                  }
                  className={`w-full resize-y rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 outline-none transition-colors ${
                    fieldErrors.content
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-blue-500'
                  }`}
                />
                <div className="flex items-start justify-between gap-2">
                  {fieldErrors.content ? (
                    <p id="content-error" className="text-xs text-rose-600">
                      {fieldErrors.content}
                    </p>
                  ) : (
                    <span className="text-xs text-slate-400">
                      Tối thiểu 10 ký tự.
                    </span>
                  )}
                  <span className="shrink-0 text-xs text-slate-400">
                    {content.length}/{MAX_CONTENT_LENGTH}
                  </span>
                </div>
              </div>

              {/* Xác nhận đồng ý liên hệ lại (BR18, TC24, TC27) */}
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    id="consent_to_contact"
                    name="consent_to_contact"
                    type="checkbox"
                    checked={consentToContact}
                    onChange={(event) => {
                      setConsentToContact(event.target.checked);
                      if (fieldErrors.consent_to_contact) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          consent_to_contact: undefined,
                        }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.consent_to_contact)}
                    aria-describedby={
                      fieldErrors.consent_to_contact
                        ? 'consent-error'
                        : undefined
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-xs leading-relaxed text-slate-700">
                    Tôi đồng ý để Trung tâm Anh ngữ Global Link sử dụng thông
                    tin trên nhằm <strong>liên hệ lại tư vấn khóa học</strong>.{' '}
                    <span className="text-rose-600">*</span>
                  </span>
                </label>
                {fieldErrors.consent_to_contact && (
                  <p id="consent-error" className="pl-7 text-xs text-rose-600">
                    {fieldErrors.consent_to_contact}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" />
                  <span>Thông tin chỉ dùng cho mục đích tư vấn tuyển sinh.</span>
                </p>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  <span>{isSubmitting ? 'Đang gửi...' : 'Gửi yêu cầu tư vấn'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
