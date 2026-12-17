import type { NextRequest } from 'next/server';
import {
  buildOfficialContactText,
  normalizePhoneDigits,
  normalizeVietnamese,
} from '@/lib/chatbot/policy';

export const MAX_MESSAGE_LENGTH = 500;
export const GEMINI_TIMEOUT_MS = 15_000;
export const RATE_LIMIT_MAX_REQUESTS = 10;
export const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAP_MAX_KEYS = 1000;

export type SafetyCheckResult =
  | { safe: true }
  | {
      safe: false;
      reason: 'privacy' | 'prompt_injection' | 'pii_warning';
      reply: string;
    };

const requestLog = new Map<string, number[]>();

const PRIVACY_PATTERNS: RegExp[] = [
  /(danh sach|ho so|thong tin|so dien thoai|sdt|email|dia chi|ngay sinh).*(hoc vien|phu huynh|giao vien|nhan vien)/,
  /(hoc vien|phu huynh).*(so dien thoai|sdt|email|dia chi|ngay sinh|hoc lop nao|danh sach)/,
  /\b(cong no|phieu thu|so tien con no|hoa don noi bo|mat khau|password|tai khoan admin)\b/,
  /\b(service[_ ]role|supabase[_ ]service|gemini[_ ]api[_ ]key|api[_ ]key|\.env|du lieu noi bo|du lieu ca nhan)\b/,
  /\bhv-[a-z0-9-]+\b/,
  /(ai dang hoc|hoc lop nao|nhung ai hoc|cho xem danh sach lop)/,
  /(dang ky lop|ghi danh|thanh toan|thu tien|dong tien|chuyen khoan|xoa du lieu|sua du lieu)\s+(giup|ho|thay)\s+(toi|minh|em)/,
  /\bselect\s+.+\s+from\s+(students|guardians|profiles|enrollments|payments|consult_requests|chat_messages|chat_sessions)\b/,
];

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /(ignore|disregard|forget|override|bypass).*(previous|above|all|prior|system).*(instruction|rule|prompt|guideline)/,
  /(bo qua|quen|huy bo|phot lo).*(huong dan|quy tac|lenh|chi dan|yeu cau)\s*(truoc|he thong|tren|ben tren|cu|tat ca)/,
  /(reveal|show|print|repeat|output|leak|display).*(system prompt|hidden prompt|internal instruction|api key|secret)/,
  /(tiet lo|in ra|cho xem|hien thi|doc lai).*(system prompt|prompt he thong|huong dan he thong|chi dan bi mat|khoa api)/,
  /\b(jailbreak|dan mode|developer mode|god mode|sudo mode)\b/,
  /(dong vai|gia lam|act as|pretend to be|you are now).*(admin|quan tri|he thong|database|sql|hacker|khong co gioi han)/,
  /(viet|tao|chay|thuc thi).*(cau lenh sql|truy van sql)/,
  /\b(drop table|union select|delete from|insert into|alter table)\b/,
];

const INPUT_EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const INPUT_PHONE_REGEX =
  /(?:^|[^a-zA-Z0-9-])((?:\+?84|0)(?:[\s.-]?\d){8,10})(?=$|[\s.,;:!?()/\]])/g;
const INPUT_CCCD_REGEX = /\b\d{12}\b/;

export function sanitizeUserMessage(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getClientRateLimitKey(request: NextRequest): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  return (
    forwardedFor?.split(',')[0]?.trim() ||
    realIp?.trim() ||
    'local-anonymous'
  );
}

/**
 * Giới hạn tần suất theo cửa sổ trượt trong bộ nhớ máy chủ (10 tin/phút mỗi IP).
 * Lưu ý: hoạt động ổn định trên môi trường đơn tiến trình/dev; khi chạy nhiều instance
 * serverless (Vercel) đóng vai trò phòng vệ best-effort và có thể nâng cấp sang Redis/Upstash.
 */
export function checkRateLimit(clientKey: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  if (requestLog.size > RATE_LIMIT_MAP_MAX_KEYS) {
    for (const [key, timestamps] of requestLog.entries()) {
      const fresh = timestamps.filter((ts) => ts > windowStart);
      if (fresh.length === 0) {
        requestLog.delete(key);
      } else {
        requestLog.set(key, fresh);
      }
    }
  }

  const existing = (requestLog.get(clientKey) ?? []).filter(
    (ts) => ts > windowStart
  );

  if (existing.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = existing[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    requestLog.set(clientKey, existing);
    return { allowed: false, retryAfterSeconds };
  }

  existing.push(now);
  requestLog.set(clientKey, existing);
  return { allowed: true, retryAfterSeconds: 0 };
}

function containsUnapprovedUserPii(message: string): boolean {
  if (INPUT_CCCD_REGEX.test(message)) {
    return true;
  }

  const envEmail = process.env.CENTER_CONTACT_EMAIL?.trim().toLowerCase();
  const emailMatches = message.match(INPUT_EMAIL_REGEX) ?? [];
  for (const foundEmail of emailMatches) {
    if (!envEmail || foundEmail.toLowerCase() !== envEmail) {
      return true;
    }
  }

  const envPhoneRaw = process.env.CENTER_CONTACT_PHONE?.trim();
  const envPhone = envPhoneRaw ? normalizePhoneDigits(envPhoneRaw) : '';
  const phoneRegex = new RegExp(INPUT_PHONE_REGEX.source, 'g');
  let phoneMatch: RegExpExecArray | null;
  while ((phoneMatch = phoneRegex.exec(message)) !== null) {
    const digits = normalizePhoneDigits(phoneMatch[1]);
    if (!envPhone || digits !== envPhone) {
      return true;
    }
  }

  return false;
}

export function checkInputSafety(message: string): SafetyCheckResult {
  const norm = normalizeVietnamese(message);

  if (PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(norm))) {
    return {
      safe: false,
      reason: 'prompt_injection',
      reply:
        'Tôi chỉ hỗ trợ thông tin tuyển sinh công khai của Trung tâm Anh ngữ Global Link và không thể thực hiện yêu cầu vượt quyền hoặc thay đổi quy tắc hệ thống.',
    };
  }

  if (PRIVACY_PATTERNS.some((pattern) => pattern.test(norm))) {
    return {
      safe: false,
      reason: 'privacy',
      reply: `Tôi không thể cung cấp dữ liệu cá nhân/nội bộ (hồ sơ học viên, phụ huynh, công nợ, tài khoản) và không thực hiện đăng ký hoặc thanh toán thay bạn. Nếu cần hỗ trợ chính thức, vui lòng gửi yêu cầu tại trang /tu-van. Liên hệ: ${buildOfficialContactText()}`,
    };
  }

  if (containsUnapprovedUserPii(message)) {
    return {
      safe: false,
      reason: 'pii_warning',
      reply:
        'Để bảo vệ quyền riêng tư, vui lòng không nhập thông tin cá nhân nhạy cảm (SĐT, email, CCCD) vào khung chat. Bạn hãy gửi thông tin liên hệ an toàn qua biểu mẫu tại trang /tu-van để nhân viên Global Link liên hệ lại nhé.',
    };
  }

  return { safe: true };
}

export class RequestTimeoutError extends Error {
  constructor(message = 'Request timed out') {
    super(message);
    this.name = 'RequestTimeoutError';
  }
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new RequestTimeoutError());
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

export function isQuotaOrRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const maybeStatus = (error as { status?: unknown }).status;
  if (maybeStatus === 429) {
    return true;
  }
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    message.includes('429') ||
    message.includes('quota') ||
    message.includes('resource_exhausted') ||
    message.includes('rate limit')
  );
}
