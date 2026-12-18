import type { SupabaseClient } from '@supabase/supabase-js';
import type { ErrorCode } from '@/types/api';

/**
 * Dịch vụ tiếp nhận và xử lý yêu cầu tư vấn (UC11, UC12, FR12, FR13, BR17, BR18).
 * Phần GL-50 triển khai luồng khách công khai (kèm trường ẩn chống bot honeypot và rate-limit).
 */
export const CONSULTATIONS_SERVICE_STATUS = 'public_ready' as const;

export const HONEYPOT_FIELD_NAMES = ['website', 'company_website', 'hp'] as const;

export const MIN_FULL_NAME_LENGTH = 2;
export const MAX_FULL_NAME_LENGTH = 200;
export const MAX_PHONE_LENGTH = 30;
export const MIN_PHONE_DIGITS = 8;
export const MAX_PHONE_DIGITS = 15;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_CONTACT_LENGTH = 300;
export const MAX_CONTENT_LENGTH = 2000;

export const CONSULTATION_RATE_LIMIT_MAX = 5;
export const CONSULTATION_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

const PHONE_CHAR_REGEX = /^[0-9+\-.\s()]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface CreateConsultationInput {
  fullName: string;
  contact: string;
  content: string;
  consent: true;
  honeypotTriggered: boolean;
}

export interface PublicConsultationSubmission {
  accepted: true;
  status: 'new';
  submitted_at: string;
}

export type ConsultationValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export class ConsultationServiceError extends Error {
  readonly code: ErrorCode;
  readonly overrideMessage?: string;
  readonly field?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'ConsultationServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

interface DbErrorLike {
  code?: string;
  message?: string;
  details?: string;
}

const rateLimitStore = new Map<string, number[]>();

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidConsultationPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_PHONE_LENGTH) {
    return false;
  }
  if (!PHONE_CHAR_REGEX.test(trimmed)) {
    return false;
  }
  const digitCount = trimmed.replace(/\D/g, '').length;
  return digitCount >= MIN_PHONE_DIGITS && digitCount <= MAX_PHONE_DIGITS;
}

export function isValidConsultationEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_EMAIL_LENGTH) {
    return false;
  }
  return EMAIL_REGEX.test(trimmed);
}

export function composeConsultationContact(
  phone: string,
  email?: string | null
): string {
  const normalizedPhone = phone.trim();
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (normalizedEmail) {
    return `${normalizedPhone} | ${normalizedEmail}`;
  }
  return normalizedPhone;
}

export function isHoneypotTriggered(raw: unknown): boolean {
  if (!isPlainObject(raw)) {
    return false;
  }
  return HONEYPOT_FIELD_NAMES.some((fieldName) => {
    const val = raw[fieldName];
    return typeof val === 'string' && val.trim().length > 0;
  });
}

export function validateCreateConsultationPayload(
  raw: unknown
): ConsultationValidationResult<CreateConsultationInput> {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Dữ liệu yêu cầu tư vấn phải là một đối tượng JSON',
    };
  }

  if (isHoneypotTriggered(raw)) {
    return {
      ok: true,
      data: {
        fullName: '',
        contact: '',
        content: '',
        consent: true,
        honeypotTriggered: true,
      },
    };
  }

  const rawFullName = raw.full_name ?? raw.fullName;
  if (typeof rawFullName !== 'string' || rawFullName.trim().length === 0) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Vui lòng nhập họ và tên.',
      field: 'full_name',
    };
  }
  const fullName = rawFullName.trim();
  if (fullName.length < MIN_FULL_NAME_LENGTH) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Họ và tên cần có ít nhất 2 ký tự.',
      field: 'full_name',
    };
  }
  if (fullName.length > MAX_FULL_NAME_LENGTH) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: `Họ và tên tối đa ${MAX_FULL_NAME_LENGTH} ký tự.`,
      field: 'full_name',
    };
  }

  const hasPhoneKey = 'phone' in raw;
  const hasContactKey = 'contact' in raw;
  const hasEmailKey = 'email' in raw;
  const useFormMode = hasPhoneKey || (!hasContactKey && hasEmailKey);

  let contact = '';

  if (useFormMode) {
    const rawPhone = raw.phone;
    if (typeof rawPhone !== 'string' || rawPhone.trim().length === 0) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập số điện thoại.',
        field: 'phone',
      };
    }
    const phone = rawPhone.trim();
    if (!isValidConsultationPhone(phone)) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ số điện thoại.',
        field: 'phone',
      };
    }

    let normalizedEmail: string | null = null;
    if (raw.email !== undefined && raw.email !== null) {
      if (typeof raw.email !== 'string') {
        return {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: 'Kiểm tra địa chỉ email hoặc để trống.',
          field: 'email',
        };
      }
      const trimmedEmail = raw.email.trim();
      if (trimmedEmail.length > 0) {
        if (!isValidConsultationEmail(trimmedEmail)) {
          return {
            ok: false,
            code: 'VALIDATION_ERROR',
            message: 'Kiểm tra địa chỉ email hoặc để trống.',
            field: 'email',
          };
        }
        normalizedEmail = trimmedEmail.toLowerCase();
      }
    }

    contact = composeConsultationContact(phone, normalizedEmail);
    if (contact.length > MAX_CONTACT_LENGTH) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Thông tin liên hệ vượt quá độ dài cho phép.',
        field: 'email',
      };
    }
  } else {
    const rawContact = raw.contact;
    if (typeof rawContact !== 'string' || rawContact.trim().length === 0) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập số điện thoại hoặc email liên hệ.',
        field: 'contact',
      };
    }
    contact = rawContact.trim();
    if (
      contact.length > MAX_CONTACT_LENGTH ||
      (!isValidConsultationPhone(contact) && !isValidConsultationEmail(contact))
    ) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập số điện thoại hoặc email liên hệ hợp lệ.',
        field: 'contact',
      };
    }
    if (isValidConsultationEmail(contact)) {
      contact = contact.toLowerCase();
    }
  }

  const rawContent = raw.content;
  if (typeof rawContent !== 'string' || rawContent.trim().length === 0) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Vui lòng nhập nội dung cần tư vấn.',
      field: 'content',
    };
  }
  const content = rawContent.trim();
  if (content.length > MAX_CONTENT_LENGTH) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: `Nội dung cần tư vấn tối đa ${MAX_CONTENT_LENGTH} ký tự.`,
      field: 'content',
    };
  }

  if (raw.consent !== true) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Bạn cần đồng ý để trung tâm liên hệ lại trước khi gửi.',
      field: 'consent',
    };
  }

  return {
    ok: true,
    data: {
      fullName,
      contact,
      content,
      consent: true,
      honeypotTriggered: false,
    },
  };
}

export function mapConsultationDbError(
  error: DbErrorLike | null | undefined
): ConsultationServiceError {
  if (!error) {
    return new ConsultationServiceError('INTERNAL_ERROR');
  }
  if (error.code === '42501') {
    return new ConsultationServiceError(
      'FORBIDDEN',
      'Không có quyền gửi yêu cầu tư vấn.'
    );
  }
  if (error.code === '23514' || error.code === '22001') {
    return new ConsultationServiceError(
      'VALIDATION_ERROR',
      'Thông tin gửi yêu cầu tư vấn chưa hợp lệ.'
    );
  }
  return new ConsultationServiceError('INTERNAL_ERROR');
}

export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }

  return 'unknown';
}

export function checkConsultationRateLimit(
  key: string,
  now: number = Date.now(),
  options?: { max?: number; windowMs?: number }
): { allowed: boolean; retryAfterSeconds: number } {
  const max = options?.max ?? CONSULTATION_RATE_LIMIT_MAX;
  const windowMs = options?.windowMs ?? CONSULTATION_RATE_LIMIT_WINDOW_MS;
  const normalizedKey = key.trim() || 'unknown';
  const windowStart = now - windowMs;

  if (rateLimitStore.size > 500) {
    for (const [entryKey, timestamps] of rateLimitStore.entries()) {
      const active = timestamps.filter((ts) => ts > windowStart);
      if (active.length === 0) {
        rateLimitStore.delete(entryKey);
      } else {
        rateLimitStore.set(entryKey, active);
      }
    }
  }

  const existing = rateLimitStore.get(normalizedKey) ?? [];
  const activeTimestamps = existing.filter((ts) => ts > windowStart);

  if (activeTimestamps.length >= max) {
    rateLimitStore.set(normalizedKey, activeTimestamps);
    const oldest = activeTimestamps[0] ?? now;
    const retryAfterMs = Math.max(oldest + windowMs - now, 1000);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  activeTimestamps.push(now);
  rateLimitStore.set(normalizedKey, activeTimestamps);

  return {
    allowed: true,
    retryAfterSeconds: 0,
  };
}

export function resetConsultationRateLimitStore(): void {
  rateLimitStore.clear();
}

export async function createPublicConsultation(
  supabase: SupabaseClient,
  input: CreateConsultationInput
): Promise<PublicConsultationSubmission> {
  const submittedAt = new Date().toISOString();

  if (input.honeypotTriggered) {
    return {
      accepted: true,
      status: 'new',
      submitted_at: submittedAt,
    };
  }

  const { error } = await supabase.from('consult_requests').insert({
    full_name: input.fullName,
    contact: input.contact,
    content: input.content,
    consent: true,
    status: 'new',
  });

  if (error) {
    throw mapConsultationDbError(error);
  }

  return {
    accepted: true,
    status: 'new',
    submitted_at: submittedAt,
  };
}
