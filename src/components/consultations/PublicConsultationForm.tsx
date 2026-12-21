'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import {
  AlertBanner,
  Button,
  FormField,
  TextareaInput,
  TextInput,
} from '@/components/ui';
import {
  MAX_CONTENT_LENGTH,
  MAX_EMAIL_LENGTH,
  MAX_FULL_NAME_LENGTH,
  MAX_PHONE_LENGTH,
  MIN_FULL_NAME_LENGTH,
  composeConsultationContact,
  isValidConsultationEmail,
  isValidConsultationPhone,
} from '@/services/consultations.service';
import type { ApiErrorResponse, ApiSuccessResponse } from '@/types/api';

type FormFieldName = 'full_name' | 'phone' | 'email' | 'content' | 'consent';
type FieldErrors = Partial<Record<FormFieldName, string>>;
type SubmitState = 'idle' | 'submitting' | 'success' | 'error' | 'timeout';

interface SubmittedSummary {
  fullName: string;
  contact: string;
}

const SUBMIT_TIMEOUT_MS = 15_000;

const FIELD_ELEMENT_IDS: Record<FormFieldName, string> = {
  full_name: 'consult-full-name',
  phone: 'consult-phone',
  email: 'consult-email',
  content: 'consult-content',
  consent: 'consult-consent',
};

const FIELD_ORDER: FormFieldName[] = [
  'full_name',
  'phone',
  'email',
  'content',
  'consent',
];

function focusFirstErrorField(errors: FieldErrors) {
  const firstKey = FIELD_ORDER.find((key) => Boolean(errors[key]));
  if (!firstKey) {
    return;
  }
  const el = document.getElementById(FIELD_ELEMENT_IDS[firstKey]);
  if (el instanceof HTMLElement) {
    el.focus();
  }
}

export function PublicConsultationForm() {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [content, setContent] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitState, setSubmitState] = useState<SubmitState>('idle');
  const [serverError, setServerError] = useState<string | null>(null);
  const [submittedSummary, setSubmittedSummary] =
    useState<SubmittedSummary | null>(null);

  const hasValidationErrors = Object.values(fieldErrors).some(Boolean);
  const isSubmitting = submitState === 'submitting';

  function clearFieldError(field: FormFieldName) {
    setFieldErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (submitState === 'error' || submitState === 'timeout') {
      setSubmitState('idle');
      setServerError(null);
    }
  }

  function validateForm(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();
    const trimmedContent = content.trim();

    if (!trimmedName) {
      errors.full_name = 'Vui lòng nhập họ và tên.';
    } else if (trimmedName.length < MIN_FULL_NAME_LENGTH) {
      errors.full_name = 'Họ và tên cần có ít nhất 2 ký tự.';
    } else if (trimmedName.length > MAX_FULL_NAME_LENGTH) {
      errors.full_name = `Họ và tên tối đa ${MAX_FULL_NAME_LENGTH} ký tự.`;
    }

    if (!trimmedPhone) {
      errors.phone = 'Vui lòng nhập số điện thoại.';
    } else if (!isValidConsultationPhone(trimmedPhone)) {
      errors.phone = 'Vui lòng nhập đầy đủ số điện thoại.';
    }

    if (trimmedEmail && !isValidConsultationEmail(trimmedEmail)) {
      errors.email = 'Kiểm tra địa chỉ email hoặc để trống.';
    }

    if (!trimmedContent) {
      errors.content = 'Vui lòng nhập nội dung cần tư vấn.';
    } else if (trimmedContent.length > MAX_CONTENT_LENGTH) {
      errors.content = `Nội dung cần tư vấn tối đa ${MAX_CONTENT_LENGTH} ký tự.`;
    }

    if (!consent) {
      errors.consent = 'Bạn cần đồng ý để trung tâm liên hệ lại trước khi gửi.';
    }

    return errors;
  }

  async function submitConsultation() {
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitState('idle');
      setServerError(null);
      focusFirstErrorField(errors);
      return;
    }

    setFieldErrors({});
    setServerError(null);
    setSubmitState('submitting');

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, SUBMIT_TIMEOUT_MS);

    try {
      const response = await fetch('/api/consultations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          content: content.trim(),
          consent,
          website,
        }),
      });

      const json = (await response.json().catch(() => null)) as
        | ApiSuccessResponse<{ accepted: true; status: 'new'; submitted_at: string }>
        | ApiErrorResponse
        | null;

      if (!response.ok) {
        const apiErr = json && 'error' in json ? json.error : undefined;
        if (apiErr?.field && apiErr.field in FIELD_ELEMENT_IDS) {
          const targetField = apiErr.field as FormFieldName;
          const nextErrors: FieldErrors = {
            [targetField]: apiErr.message,
          };
          setFieldErrors(nextErrors);
          setSubmitState('idle');
          focusFirstErrorField(nextErrors);
          return;
        }

        setSubmitState('error');
        setServerError(
          apiErr?.message ??
            'Thông tin bạn nhập vẫn còn trên trang. Hãy kiểm tra lại hoặc thử gửi lại sau.'
        );
        return;
      }

      setSubmittedSummary({
        fullName: fullName.trim(),
        contact: composeConsultationContact(phone, email),
      });
      setSubmitState('success');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setSubmitState('timeout');
        setServerError(
          'Trung tâm có thể đã nhận được yêu cầu. Hãy kiểm tra kết quả hoặc thử gửi lại sau ít phút.'
        );
      } else {
        setSubmitState('error');
        setServerError(
          'Thông tin bạn nhập vẫn còn trên trang. Hãy kiểm tra kết nối rồi thử lại.'
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    void submitConsultation();
  }

  function handleResetForNewRequest() {
    setFullName('');
    setPhone('');
    setEmail('');
    setContent('');
    setConsent(false);
    setWebsite('');
    setFieldErrors({});
    setServerError(null);
    setSubmittedSummary(null);
    setSubmitState('idle');
  }

  if (submitState === 'success' && submittedSummary) {
    return (
      <section
        aria-live="polite"
        className="glass-content glass-lift rounded-3xl p-6 sm:p-8"
      >
        <div className="space-y-5">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1f6e59]/12 text-[var(--success)]">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-xl font-extrabold tracking-[-0.02em] text-[var(--foreground)]">
                Đã nhận yêu cầu tư vấn
              </h2>
              <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
                Global Link sẽ liên hệ qua thông tin bạn đã cung cấp. Yêu cầu này
                chưa giữ chỗ trong lớp.
              </p>
            </div>
          </div>

          <div className="glass-decorative space-y-2 rounded-2xl p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--muted-foreground)]">Họ và tên</span>
              <span className="min-w-0 break-words text-right font-semibold text-[var(--foreground)]">
                {submittedSummary.fullName}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--muted-foreground)]">Thông tin liên hệ</span>
              <span className="min-w-0 break-all text-right font-semibold text-[var(--foreground)]">
                {submittedSummary.contact}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--muted-foreground)]">Trạng thái</span>
              <span className="inline-flex items-center rounded-full border border-[#1f3a68]/20 bg-[#1f3a68]/10 px-2.5 py-0.5 text-xs font-semibold text-[var(--primary)]">
                Mới
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href="/"
              className="inline-flex flex-1 items-center justify-center rounded-full bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-all hover:bg-[var(--primary-hover)]"
            >
              Quay lại trang chủ
            </Link>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={handleResetForNewRequest}
              className="flex-1"
            >
              Gửi yêu cầu khác
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="glass-content glass-lift rounded-3xl p-6 sm:p-8">
      <div className="mb-6 space-y-1.5">
        <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
          Thông tin liên hệ
        </h2>
        <p className="text-sm text-[var(--muted-foreground)]">
          {hasValidationErrors
            ? 'Vui lòng kiểm tra những mục được đánh dấu bên dưới.'
            : 'Hãy viết điều bạn muốn trao đổi với nhân viên.'}
        </p>
      </div>

      {isSubmitting && (
        <div
          role="status"
          aria-live="polite"
          className="mb-5 flex items-start gap-3 rounded-2xl border border-[#1f3a68]/20 bg-[#1f3a68]/10 px-4 py-3 text-sm text-[var(--primary)]"
        >
          <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[var(--primary)]" />
          <div className="space-y-0.5">
            <p className="font-semibold">Đang gửi yêu cầu…</p>
            <p>Vui lòng chờ trong giây lát.</p>
          </div>
        </div>
      )}

      {submitState === 'error' && serverError && (
        <AlertBanner
          variant="error"
          title="Chưa gửi được yêu cầu"
          message={serverError}
          onRetry={() => void submitConsultation()}
          retryLabel="Gửi lại yêu cầu"
          className="mb-5"
        />
      )}

      {submitState === 'timeout' && serverError && (
        <AlertBanner
          variant="warning"
          title="Chưa xác nhận được kết quả"
          message={serverError}
          onRetry={() => void submitConsultation()}
          retryLabel="Gửi lại yêu cầu"
          className="mb-5"
        />
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormField
          htmlFor={FIELD_ELEMENT_IDS.full_name}
          label="Họ và tên"
          required
          error={fieldErrors.full_name}
        >
          <TextInput
            id={FIELD_ELEMENT_IDS.full_name}
            name="full_name"
            type="text"
            autoComplete="name"
            maxLength={MAX_FULL_NAME_LENGTH}
            placeholder="Nhập họ và tên"
            value={fullName}
            disabled={isSubmitting}
            hasError={Boolean(fieldErrors.full_name)}
            aria-describedby={
              fieldErrors.full_name
                ? `${FIELD_ELEMENT_IDS.full_name}-error`
                : undefined
            }
            onChange={(event) => {
              setFullName(event.target.value);
              clearFieldError('full_name');
            }}
          />
        </FormField>

        <FormField
          htmlFor={FIELD_ELEMENT_IDS.phone}
          label="Số điện thoại"
          required
          error={fieldErrors.phone}
        >
          <TextInput
            id={FIELD_ELEMENT_IDS.phone}
            name="phone"
            type="tel"
            autoComplete="tel"
            maxLength={MAX_PHONE_LENGTH}
            placeholder="Nhập số điện thoại"
            value={phone}
            disabled={isSubmitting}
            hasError={Boolean(fieldErrors.phone)}
            aria-describedby={
              fieldErrors.phone ? `${FIELD_ELEMENT_IDS.phone}-error` : undefined
            }
            onChange={(event) => {
              setPhone(event.target.value);
              clearFieldError('phone');
            }}
          />
        </FormField>

        <FormField
          htmlFor={FIELD_ELEMENT_IDS.email}
          label="Email (không bắt buộc)"
          error={fieldErrors.email}
        >
          <TextInput
            id={FIELD_ELEMENT_IDS.email}
            name="email"
            type="email"
            autoComplete="email"
            maxLength={MAX_EMAIL_LENGTH}
            placeholder="Nhập email"
            value={email}
            disabled={isSubmitting}
            hasError={Boolean(fieldErrors.email)}
            aria-describedby={
              fieldErrors.email ? `${FIELD_ELEMENT_IDS.email}-error` : undefined
            }
            onChange={(event) => {
              setEmail(event.target.value);
              clearFieldError('email');
            }}
          />
        </FormField>

        <FormField
          htmlFor={FIELD_ELEMENT_IDS.content}
          label="Nội dung cần tư vấn"
          required
          error={fieldErrors.content}
          hint={`${content.length}/${MAX_CONTENT_LENGTH} ký tự`}
        >
          <TextareaInput
            id={FIELD_ELEMENT_IDS.content}
            name="content"
            rows={4}
            maxLength={MAX_CONTENT_LENGTH}
            placeholder="Nhập khóa học quan tâm, trình độ hiện tại hoặc khung giờ học mong muốn..."
            value={content}
            disabled={isSubmitting}
            hasError={Boolean(fieldErrors.content)}
            aria-describedby={
              fieldErrors.content
                ? `${FIELD_ELEMENT_IDS.content}-error`
                : `${FIELD_ELEMENT_IDS.content}-hint`
            }
            onChange={(event) => {
              setContent(event.target.value);
              clearFieldError('content');
            }}
          />
        </FormField>

        {/* Trường ẩn chống bot (honeypot) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed -left-[9999px] h-px w-px overflow-hidden opacity-0"
        >
          <label htmlFor="consult-website">Website</label>
          <input
            id="consult-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </div>

        <div className="space-y-1.5 pt-1">
          <label
            htmlFor={FIELD_ELEMENT_IDS.consent}
            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-sm transition-colors ${
              fieldErrors.consent
                ? 'border-[#9d373d]/40 bg-[#9d373d]/8'
                : 'glass-decorative hover:bg-white/60'
            }`}
          >
            <input
              id={FIELD_ELEMENT_IDS.consent}
              name="consent"
              type="checkbox"
              checked={consent}
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldErrors.consent) || undefined}
              aria-describedby={
                fieldErrors.consent
                  ? `${FIELD_ELEMENT_IDS.consent}-error`
                  : undefined
              }
              onChange={(event) => {
                setConsent(event.target.checked);
                clearFieldError('consent');
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--input)] accent-[var(--primary)]"
            />
            <span className="leading-relaxed text-[var(--foreground)]/85">
              Tôi đồng ý để Global Link liên hệ lại về yêu cầu tư vấn này.
            </span>
          </label>

          {fieldErrors.consent && (
            <p
              id={`${FIELD_ELEMENT_IDS.consent}-error`}
              role="alert"
              className="text-xs font-medium text-[var(--danger)]"
            >
              {fieldErrors.consent}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={isSubmitting}
          loadingText="Đang gửi yêu cầu..."
          className="w-full py-3 text-sm font-semibold"
        >
          Gửi yêu cầu tư vấn
        </Button>
      </form>
    </section>
  );
}
