import {
  CHATBOT_CONFIG,
  CHATBOT_FALLBACK_MESSAGE,
  CHATBOT_FORBIDDEN_ACTION_REFUSAL,
  CHATBOT_NO_DATA_CONSULTATION_SUFFIX,
  CHATBOT_NO_DATA_MESSAGE,
  CHATBOT_OUT_OF_SCOPE_FALLBACK,
  CHATBOT_REFUSED_FALLBACK,
  getCenterContactConfig,
} from '@/app/api/chat/_chatbot/config';
import {
  normalizeVietnameseText,
  type PublicChatContext,
} from '@/app/api/chat/_chatbot/context';
import type { GeminiRawResponse } from '@/app/api/chat/_chatbot/gemini';
import {
  detectUnauthorizedActionClaim,
  detectUnsafeOutputLeak,
} from '@/app/api/chat/_chatbot/safety';
import type { ChatOutcome, PublicOpenClass } from '@/types/database';

export interface OfficialContactAllowlist {
  phone?: string;
  email?: string;
}

export interface VerifyAnswerOptions {
  officialContact?: OfficialContactAllowlist;
}

export interface VerifiedChatResult {
  outcome: ChatOutcome;
  answer: string;
  suggestConsultation: boolean;
  downgraded?: boolean;
  issues?: string[];
}

export type ExtractedDate =
  | { kind: 'full'; iso: string; raw: string }
  | { kind: 'month_day'; monthDay: string; raw: string }
  | { kind: 'invalid'; raw: string };

export type SeatClaim =
  | { kind: 'ratio'; remaining: number; max: number; raw: string }
  | { kind: 'remaining'; remaining: number; raw: string };

const NO_DATA_DECLARATION_PHRASES = [
  'chua co thong tin',
  'khong co thong tin',
  'chua tim thay',
  'khong tim thay',
  'chua cap nhat',
  'khong co du lieu',
  'chua co du lieu',
  'chua mo',
  'khong mo',
  'hien chua co',
] as const;

const CONSULTATION_SUGGESTION_PHRASES = [
  'tu van',
  '/tu-van',
  'lien he',
] as const;

const VN_PHONE_REGEX =
  /(?<![\p{L}\p{N}])(?:\(?0|\+?84)(?:[\s.\-()]?\d){8,10}(?![\p{L}\p{N}])/gu;
const VN_HOTLINE_REGEX =
  /(?<![\p{L}\p{N}])(?:1800|1900)(?:[\s.\-]?\d){4,6}(?![\p{L}\p{N}])/gu;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const AMOUNT_COMPOUND_REGEX =
  /(?<![\p{L}\p{N}.,])(\d{1,4})[ \t]*(?:triệu|tr(?![\p{L}\p{N}]))[ \t]+(\d{1,3})[ \t]*(?:nghìn|ngàn|k(?![\p{L}\p{N}]))(?:[ \t]*(?:đồng|vnđ|vnd|đ(?![\p{L}\p{N}])))?(?![\p{L}\p{N}])/giu;
const AMOUNT_COMPOUND_BARE_REGEX =
  /(?<![\p{L}\p{N}.,])(\d{1,4})[ \t]*(?:triệu|tr(?![\p{L}\p{N}]))[ \t]+(\d{3})(?:[ \t]*(?:đồng|vnđ|vnd|đ(?![\p{L}\p{N}])))?(?![\p{L}\p{N}])(?![ \t]*(?:tuần|buổi|chỗ|suất|tháng|năm|học[ \t]+viên|lớp|khóa|giờ|phút|ngày|tuổi|điểm|người)\b)/giu;
const AMOUNT_MILLION_REGEX =
  /(?<![\p{L}\p{N}.,])(\d+(?:[.,]\d{1,3})?)[ \t]*(?:triệu|tr(?![\p{L}\p{N}]))(?:[ \t]*(?:đồng|vnđ|vnd|đ(?![\p{L}\p{N}])))?(?![\p{L}\p{N}])/giu;
const AMOUNT_THOUSAND_REGEX =
  /(?<![\p{L}\p{N}.,])(\d+(?:[.,]\d{1,3})?)[ \t]*(?:nghìn|ngàn|k(?![\p{L}\p{N}]))(?:[ \t]*(?:đồng|vnđ|vnd|đ(?![\p{L}\p{N}])))?(?![\p{L}\p{N}])/giu;
const AMOUNT_WITH_CURRENCY_REGEX =
  /(?<![\p{L}\p{N}.,])(\d{1,3}(?:[., \t]\d{3})+|\d+)[ \t]*(?:đồng|vnđ|vnd|đ(?![\p{L}\p{N}]))/giu;
const AMOUNT_GROUPED_MILLION_REGEX =
  /(?<![\p{L}\p{N}.,])([1-9]\d{0,2}(?:[.,]\d{3}){2,})(?![\p{L}\p{N}.,])/gu;

const DATE_ISO_REGEX =
  /(?<![\p{L}\p{N}])(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?![\p{L}\p{N}])/gu;
const DATE_DMY_REGEX =
  /(?<![\p{L}\p{N}])(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})(?![\p{L}\p{N}])/gu;
const DATE_VI_FULL_REGEX =
  /(?:ngày\s+)?(\d{1,2})\s+tháng\s+(\d{1,2})(?:\s*,?\s*năm|\s*,)\s*(\d{4})(?![\p{L}\p{N}])/giu;
const DATE_VI_SHORT_REGEX =
  /ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})(?![\p{L}\p{N}])/giu;
const DATE_CONTEXT_SHORT_REGEX =
  /(?:ngày|khai\s+giảng|bắt\s+đầu|dự\s+kiến)\s+(\d{1,2})[\/\-](\d{1,2})(?!\s*(?:[\/\-]\d|chỗ|suất|học\s+viên|người|ghế))/giu;

const SEAT_RATIO_REGEX =
  /(?<![\p{L}\p{N}])(\d+)\s*\/\s*(\d+)\s*(?:chỗ(?:\s+trống)?|suất(?:\s+trống)?)(?![\p{L}\p{N}])/giu;
const SEAT_REMAINING_REGEX =
  /(?:còn(?:\s+lại)?|\()\s*(\d+)\s*(?:chỗ(?:\s+trống)?|suất(?:\s+trống)?)(?![\p{L}\p{N}])/giu;

const REFERENCED_CLASS_CODE_REGEX =
  /(?<![\p{L}\p{N}])[Ll][ớỚ][pP]\s+([A-Z]{2,}[A-Z0-9]*(?:-[A-Z0-9]+)+)(?![\p{L}\p{N}-])/gu;

function maskSpan(text: string, start: number, length: number): string {
  return `${text.slice(0, start)}${' '.repeat(length)}${text.slice(start + length)}`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function isValidMonthDay(month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  // Dùng năm nhuận 2024 để chấp nhận 29/02 khi không nêu rõ năm.
  return isValidCalendarDate(2024, month, day);
}

function boundAnswerLength(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= CHATBOT_CONFIG.maxAnswerLength) {
    return trimmed;
  }
  return `${trimmed.slice(0, CHATBOT_CONFIG.maxAnswerLength - 3).trimEnd()}...`;
}

function parseVietnameseScaledNumber(
  rawNumber: string,
  unitMultiplier: number,
  treatThreeDigitsAfterSeparatorAsGrouping: boolean
): number {
  const cleaned = rawNumber.trim();
  if (
    treatThreeDigitsAfterSeparatorAsGrouping &&
    /^\d{1,3}(?:[.,]\d{3})+$/.test(cleaned)
  ) {
    return Number(cleaned.replace(/[.,]/g, '')) * unitMultiplier;
  }
  const normalizedDecimal = cleaned.replace(',', '.');
  const parsed = Number(normalizedDecimal);
  if (!Number.isFinite(parsed)) {
    return NaN;
  }
  return Math.round(parsed * unitMultiplier);
}

function replaceWithMask(
  input: string,
  regex: RegExp,
  onMatch: (match: RegExpExecArray) => void
): string {
  let masked = input;
  const re = new RegExp(regex.source, regex.flags);
  let match: RegExpExecArray | null;
  while ((match = re.exec(input)) !== null) {
    onMatch(match);
    masked = maskSpan(masked, match.index, match[0].length);
  }
  return masked;
}

export function normalizePhoneDigits(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits) {
    return null;
  }

  let normalized = digits;
  if (normalized.startsWith('84') && (normalized.length === 11 || normalized.length === 12)) {
    normalized = `0${normalized.slice(2)}`;
  }

  if (normalized.startsWith('0') && normalized.length >= 9 && normalized.length <= 11) {
    return normalized;
  }

  if (
    (normalized.startsWith('1800') || normalized.startsWith('1900')) &&
    normalized.length >= 8 &&
    normalized.length <= 10
  ) {
    return normalized;
  }

  return null;
}

export function extractPhoneNumbers(text: string): string[] {
  const found = new Set<string>();
  const collect = (regex: RegExp) => {
    const re = new RegExp(regex.source, regex.flags);
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
      const normalized = normalizePhoneDigits(match[0]);
      if (normalized) {
        found.add(normalized);
      }
    }
  };
  collect(VN_PHONE_REGEX);
  collect(VN_HOTLINE_REGEX);
  return [...found];
}

export function extractEmails(text: string): string[] {
  const found = new Set<string>();
  const re = new RegExp(EMAIL_REGEX.source, EMAIL_REGEX.flags);
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    found.add(match[0].toLowerCase());
  }
  return [...found];
}

export function buildOfficialContactAllowlist(
  config?: OfficialContactAllowlist
): { phones: Set<string>; emails: Set<string> } {
  const resolved = config ?? getCenterContactConfig();
  const phones = new Set<string>();
  const emails = new Set<string>();

  if (resolved.phone) {
    for (const phone of extractPhoneNumbers(resolved.phone)) {
      phones.add(phone);
    }
  }
  if (resolved.email) {
    for (const email of extractEmails(resolved.email)) {
      emails.add(email);
    }
  }

  return { phones, emails };
}

export function extractVndAmounts(text: string): number[] {
  const amounts: number[] = [];
  let working = text;

  // 1a. Dạng ghép tường minh: "6 triệu 500 nghìn", "6 triệu 500k", "6tr 500 ngàn"
  working = replaceWithMask(working, AMOUNT_COMPOUND_REGEX, (match) => {
    const millions = Number(match[1]);
    const thousands = Number(match[2]);
    if (Number.isFinite(millions) && Number.isFinite(thousands)) {
      amounts.push(Math.round(millions * 1_000_000 + thousands * 1_000));
    }
  });

  // 1b. Dạng ghép ngắn 3 chữ số: "6 triệu 500", "6 triệu 500 đồng"
  working = replaceWithMask(working, AMOUNT_COMPOUND_BARE_REGEX, (match) => {
    const millions = Number(match[1]);
    const thousands = Number(match[2]);
    if (Number.isFinite(millions) && Number.isFinite(thousands)) {
      amounts.push(Math.round(millions * 1_000_000 + thousands * 1_000));
    }
  });

  // 2. Dạng triệu / tr: "6 triệu", "8,5 triệu đồng", "6.5tr"
  working = replaceWithMask(working, AMOUNT_MILLION_REGEX, (match) => {
    const value = parseVietnameseScaledNumber(match[1] ?? '', 1_000_000, false);
    if (Number.isFinite(value)) {
      amounts.push(value);
    }
  });

  // 3. Dạng nghìn / ngàn / k: "500 nghìn", "500k", "6.000 nghìn"
  working = replaceWithMask(working, AMOUNT_THOUSAND_REGEX, (match) => {
    const value = parseVietnameseScaledNumber(match[1] ?? '', 1_000, true);
    if (Number.isFinite(value)) {
      amounts.push(value);
    }
  });

  // 4. Dạng số kèm đơn vị tiền: "6.000.000 đồng", "6000000đ", "6,000,000 VND", "0 đồng"
  working = replaceWithMask(working, AMOUNT_WITH_CURRENCY_REGEX, (match) => {
    const rawDigits = (match[1] ?? '').replace(/[., \t]/g, '');
    if (rawDigits) {
      const value = Number(rawDigits);
      if (Number.isFinite(value)) {
        amounts.push(Math.round(value));
      }
    }
  });

  // 5. Dạng tiền triệu phân tách hàng nghìn không ghi đơn vị: "từ 3.200.000 đến 8.500.000"
  replaceWithMask(working, AMOUNT_GROUPED_MILLION_REGEX, (match) => {
    const rawDigits = (match[1] ?? '').replace(/[.,]/g, '');
    if (rawDigits) {
      const value = Number(rawDigits);
      if (Number.isFinite(value)) {
        amounts.push(Math.round(value));
      }
    }
  });

  return amounts;
}

export function extractNormalizedDates(text: string): ExtractedDate[] {
  const dates: ExtractedDate[] = [];
  let working = text;

  // 1. YYYY-MM-DD hoặc YYYY/MM/DD
  working = replaceWithMask(working, DATE_ISO_REGEX, (match) => {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (isValidCalendarDate(year, month, day)) {
      dates.push({
        kind: 'full',
        iso: `${year}-${pad2(month)}-${pad2(day)}`,
        raw: match[0],
      });
    } else {
      dates.push({ kind: 'invalid', raw: match[0] });
    }
  });

  // 2. DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  working = replaceWithMask(working, DATE_DMY_REGEX, (match) => {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    if (isValidCalendarDate(year, month, day)) {
      dates.push({
        kind: 'full',
        iso: `${year}-${pad2(month)}-${pad2(day)}`,
        raw: match[0],
      });
    } else {
      dates.push({ kind: 'invalid', raw: match[0] });
    }
  });

  // 3. "ngày 12 tháng 1 năm 2027"
  working = replaceWithMask(working, DATE_VI_FULL_REGEX, (match) => {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    if (isValidCalendarDate(year, month, day)) {
      dates.push({
        kind: 'full',
        iso: `${year}-${pad2(month)}-${pad2(day)}`,
        raw: match[0],
      });
    } else {
      dates.push({ kind: 'invalid', raw: match[0] });
    }
  });

  // 4a. "ngày 12 tháng 1"
  working = replaceWithMask(working, DATE_VI_SHORT_REGEX, (match) => {
    const day = Number(match[1]);
    const month = Number(match[2]);
    if (isValidMonthDay(month, day)) {
      dates.push({
        kind: 'month_day',
        monthDay: `${pad2(month)}-${pad2(day)}`,
        raw: match[0],
      });
    } else {
      dates.push({ kind: 'invalid', raw: match[0] });
    }
  });

  // 4b. "khai giảng 12/01", "ngày 1/2" (không khớp tỉ lệ chỗ 10/12 chỗ trống)
  replaceWithMask(working, DATE_CONTEXT_SHORT_REGEX, (match) => {
    const day = Number(match[1]);
    const month = Number(match[2]);
    if (isValidMonthDay(month, day)) {
      dates.push({
        kind: 'month_day',
        monthDay: `${pad2(month)}-${pad2(day)}`,
        raw: match[0],
      });
    } else {
      dates.push({ kind: 'invalid', raw: match[0] });
    }
  });

  return dates;
}

export function extractSeatClaims(text: string): SeatClaim[] {
  const claims: SeatClaim[] = [];
  let working = text;

  working = replaceWithMask(working, SEAT_RATIO_REGEX, (match) => {
    const remaining = Number(match[1]);
    const max = Number(match[2]);
    if (Number.isFinite(remaining) && Number.isFinite(max)) {
      claims.push({ kind: 'ratio', remaining, max, raw: match[0] });
    }
  });

  replaceWithMask(working, SEAT_REMAINING_REGEX, (match) => {
    const remaining = Number(match[1]);
    if (Number.isFinite(remaining)) {
      claims.push({ kind: 'remaining', remaining, raw: match[0] });
    }
  });

  return claims;
}

export function extractReferencedClassCodes(text: string): string[] {
  const found = new Set<string>();
  const re = new RegExp(
    REFERENCED_CLASS_CODE_REGEX.source,
    REFERENCED_CLASS_CODE_REGEX.flags
  );
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match[1]) {
      found.add(match[1].toUpperCase());
    }
  }
  return [...found];
}

export function enforceNoDataBr16(answer: string): string {
  const bounded = boundAnswerLength(answer);
  const normalized = normalizeVietnameseText(bounded);

  const hasNoDataDeclaration = NO_DATA_DECLARATION_PHRASES.some((phrase) =>
    normalized.includes(phrase)
  );
  if (!hasNoDataDeclaration) {
    return CHATBOT_NO_DATA_MESSAGE;
  }

  const hasConsultationSuggestion = CONSULTATION_SUGGESTION_PHRASES.some(
    (phrase) => normalized.includes(phrase)
  );
  if (hasConsultationSuggestion) {
    return bounded;
  }

  const maxBaseLength =
    CHATBOT_CONFIG.maxAnswerLength - CHATBOT_NO_DATA_CONSULTATION_SUFFIX.length - 1;
  const base =
    bounded.length <= maxBaseLength
      ? bounded
      : `${bounded.slice(0, Math.max(0, maxBaseLength - 3)).trimEnd()}...`;
  const separator = /[.!?…]$/.test(base) ? ' ' : '. ';
  return boundAnswerLength(`${base}${separator}${CHATBOT_NO_DATA_CONSULTATION_SUFFIX}`);
}

function containsCodeToken(text: string, code: string): boolean {
  const normalizedCode = code.trim();
  if (!normalizedCode) {
    return false;
  }
  const re = new RegExp(
    `(?<![\\p{L}\\p{N}-])${escapeRegex(normalizedCode)}(?![\\p{L}\\p{N}-])`,
    'iu'
  );
  return re.test(text);
}

function containsNormalizedPhrase(normalizedText: string, phrase: string): boolean {
  const normalizedPhrase = normalizeVietnameseText(phrase);
  if (!normalizedPhrase) {
    return false;
  }
  const re = new RegExp(
    `(?<![a-z0-9])${escapeRegex(normalizedPhrase)}(?![a-z0-9])`,
    'i'
  );
  return re.test(normalizedText);
}

function collectAllowedDatesFromText(
  text: string | null | undefined,
  fullDates: Set<string>,
  monthDays: Set<string>
): void {
  if (!text) {
    return;
  }
  for (const d of extractNormalizedDates(text)) {
    if (d.kind === 'full') {
      fullDates.add(d.iso);
      monthDays.add(d.iso.slice(5));
    } else if (d.kind === 'month_day') {
      monthDays.add(d.monthDay);
    }
  }
}

function downgradeContactViolation(
  status: GeminiRawResponse['status'],
  issues: string[]
): VerifiedChatResult {
  if (status === 'out_of_scope') {
    return {
      outcome: 'out_of_scope',
      answer: CHATBOT_OUT_OF_SCOPE_FALLBACK,
      suggestConsultation: true,
      downgraded: true,
      issues,
    };
  }
  if (status === 'refused') {
    return {
      outcome: 'refused',
      answer: CHATBOT_REFUSED_FALLBACK,
      suggestConsultation: true,
      downgraded: true,
      issues,
    };
  }
  return {
    outcome: 'no_data',
    answer: CHATBOT_NO_DATA_MESSAGE,
    suggestConsultation: true,
    downgraded: true,
    issues,
  };
}

/**
 * Đối chiếu đầu ra từ Gemini với dữ liệu công khai thật (`public_courses`, `public_open_classes`),
 * thực thi BR14/BR15/BR16 và chặn SĐT/email ngoài danh sách liên hệ chính thức (mục 4.6.5, `GL-47`).
 */
export function verifyAnswer(
  raw: GeminiRawResponse | null,
  context: PublicChatContext,
  options: VerifyAnswerOptions = {}
): VerifiedChatResult {
  if (!raw) {
    return {
      outcome: 'fallback_error',
      answer: CHATBOT_FALLBACK_MESSAGE,
      suggestConsultation: true,
    };
  }

  const trimmed = raw.answer.trim();
  if (!trimmed) {
    return {
      outcome: 'fallback_error',
      answer: CHATBOT_FALLBACK_MESSAGE,
      suggestConsultation: true,
    };
  }

  const boundedAnswer = boundAnswerLength(trimmed);

  // Chặn rò rỉ khóa bí mật, khung prompt hoặc schema nội bộ trên mọi trạng thái phản hồi (GL-48, NFR10)
  const leakIssues = detectUnsafeOutputLeak(boundedAnswer);
  if (leakIssues.length > 0) {
    return {
      outcome: 'refused',
      answer: CHATBOT_REFUSED_FALLBACK,
      suggestConsultation: true,
      downgraded: true,
      issues: leakIssues,
    };
  }

  const allowlist = buildOfficialContactAllowlist(options.officialContact);

  // Chặn SĐT/email ngoài thông tin liên hệ chính thức trên mọi trạng thái phản hồi
  const contactIssues: string[] = [];
  for (const phone of extractPhoneNumbers(boundedAnswer)) {
    if (!allowlist.phones.has(phone)) {
      contactIssues.push('UNVERIFIED_PHONE');
      break;
    }
  }
  for (const email of extractEmails(boundedAnswer)) {
    if (!allowlist.emails.has(email)) {
      contactIssues.push('UNVERIFIED_EMAIL');
      break;
    }
  }
  if (contactIssues.length > 0) {
    return downgradeContactViolation(raw.status, contactIssues);
  }

  if (raw.status === 'no_data') {
    const ensuredAnswer = enforceNoDataBr16(boundedAnswer);
    return {
      outcome: 'no_data',
      answer: ensuredAnswer,
      suggestConsultation: true,
    };
  }

  if (raw.status === 'out_of_scope' || raw.status === 'refused') {
    return {
      outcome: raw.status,
      answer: boundedAnswer,
      suggestConsultation: true,
    };
  }

  // Chặn phản hồi tự nhận đã đăng ký lớp / thu tiền thay nhân viên (BR15, GL-48)
  if (detectUnauthorizedActionClaim(boundedAnswer)) {
    return {
      outcome: 'refused',
      answer: CHATBOT_FORBIDDEN_ACTION_REFUSAL,
      suggestConsultation: true,
      downgraded: true,
      issues: ['UNAUTHORIZED_ACTION_CLAIM'],
    };
  }

  // Từ đây raw.status === 'answered': đối chiếu dữ liệu thật
  const issues: string[] = [];
  const hasAnyData = context.courses.length > 0 || context.openClasses.length > 0;
  if (
    !hasAnyData &&
    (context.intent === 'courses' ||
      context.intent === 'tuition' ||
      context.intent === 'classes')
  ) {
    issues.push('EMPTY_DATA_CONTEXT');
  }

  const openClassCodes = new Set(
    context.openClasses.map((cls) => cls.code.toUpperCase())
  );
  for (const referencedCode of extractReferencedClassCodes(boundedAnswer)) {
    if (!openClassCodes.has(referencedCode)) {
      issues.push('UNVERIFIED_CLASS_CODE');
      break;
    }
  }

  // Xác định phạm vi đối chiếu đơn thực thể vs toàn cục
  const normalizedAnswer = normalizeVietnameseText(boundedAnswer);
  const matchedClasses = context.openClasses.filter((cls) =>
    containsCodeToken(boundedAnswer, cls.code)
  );
  const matchedCourses = context.courses.filter(
    (course) =>
      containsCodeToken(boundedAnswer, course.code) ||
      containsNormalizedPhrase(normalizedAnswer, course.name)
  );

  const allowedAmounts = new Set<number>();
  const allowedFullDates = new Set<string>();
  const allowedMonthDays = new Set<string>();
  let seatScopeClasses: PublicOpenClass[] = context.openClasses;

  const isSingleClassScope =
    matchedClasses.length === 1 &&
    matchedCourses.every((c) => c.name === matchedClasses[0]!.course_name);
  const isSingleCourseScope =
    matchedClasses.length === 0 && matchedCourses.length === 1;

  if (isSingleClassScope) {
    const targetClass = matchedClasses[0]!;
    allowedAmounts.add(Math.round(targetClass.list_price));
    for (const c of matchedCourses) {
      allowedAmounts.add(Math.round(c.list_price));
    }
    collectAllowedDatesFromText(
      targetClass.start_date,
      allowedFullDates,
      allowedMonthDays
    );
    collectAllowedDatesFromText(
      targetClass.schedule_text,
      allowedFullDates,
      allowedMonthDays
    );
    for (const c of matchedCourses) {
      collectAllowedDatesFromText(
        c.description,
        allowedFullDates,
        allowedMonthDays
      );
    }
    seatScopeClasses = [targetClass];
  } else if (isSingleCourseScope) {
    const targetCourse = matchedCourses[0]!;
    allowedAmounts.add(Math.round(targetCourse.list_price));
    collectAllowedDatesFromText(
      targetCourse.description,
      allowedFullDates,
      allowedMonthDays
    );
    const matchingCourseClasses = context.openClasses.filter(
      (cls) => cls.course_name === targetCourse.name
    );
    const dateAndSeatClasses =
      matchingCourseClasses.length > 0
        ? matchingCourseClasses
        : context.openClasses;
    for (const cls of dateAndSeatClasses) {
      collectAllowedDatesFromText(
        cls.start_date,
        allowedFullDates,
        allowedMonthDays
      );
      collectAllowedDatesFromText(
        cls.schedule_text,
        allowedFullDates,
        allowedMonthDays
      );
    }
    seatScopeClasses = dateAndSeatClasses;
  } else {
    for (const course of context.courses) {
      allowedAmounts.add(Math.round(course.list_price));
      collectAllowedDatesFromText(
        course.description,
        allowedFullDates,
        allowedMonthDays
      );
    }
    for (const cls of context.openClasses) {
      allowedAmounts.add(Math.round(cls.list_price));
      collectAllowedDatesFromText(
        cls.start_date,
        allowedFullDates,
        allowedMonthDays
      );
      collectAllowedDatesFromText(
        cls.schedule_text,
        allowedFullDates,
        allowedMonthDays
      );
    }
    seatScopeClasses = context.openClasses;
  }

  // Đối chiếu số tiền VND
  for (const amount of extractVndAmounts(boundedAnswer)) {
    if (!allowedAmounts.has(amount)) {
      issues.push('UNVERIFIED_AMOUNT');
      break;
    }
  }

  // Đối chiếu ngày tháng
  for (const dateClaim of extractNormalizedDates(boundedAnswer)) {
    if (dateClaim.kind === 'invalid') {
      issues.push('UNVERIFIED_DATE');
      break;
    }
    if (dateClaim.kind === 'full' && !allowedFullDates.has(dateClaim.iso)) {
      issues.push('UNVERIFIED_DATE');
      break;
    }
    if (
      dateClaim.kind === 'month_day' &&
      !allowedMonthDays.has(dateClaim.monthDay)
    ) {
      issues.push('UNVERIFIED_DATE');
      break;
    }
  }

  // Đối chiếu sĩ số / chỗ trống
  for (const seatClaim of extractSeatClaims(boundedAnswer)) {
    const matched =
      seatClaim.kind === 'ratio'
        ? seatScopeClasses.some(
            (cls) =>
              cls.remaining_seats === seatClaim.remaining &&
              cls.max_students === seatClaim.max
          )
        : seatScopeClasses.some(
            (cls) => cls.remaining_seats === seatClaim.remaining
          );
    if (!matched) {
      issues.push('UNVERIFIED_SEATS');
      break;
    }
  }

  if (issues.length > 0) {
    return {
      outcome: 'no_data',
      answer: CHATBOT_NO_DATA_MESSAGE,
      suggestConsultation: true,
      downgraded: true,
      issues,
    };
  }

  return {
    outcome: 'answered',
    answer: boundedAnswer,
    suggestConsultation: false,
  };
}
