import type { SupabaseClient } from '@supabase/supabase-js';
import { calculateAgeInVietnam } from '@/lib/api/validators';
import { sanitizePostgrestSearch } from '@/services/catalog.service';
import type { ErrorCode, PaginatedResult } from '@/types/api';
import type {
  CashierStudent,
  ClassStatus,
  Guardian,
  Student,
  UserRole,
} from '@/types/database';

export { sanitizePostgrestSearch };

export type StudentAgeGroupFilter = 'minor' | 'adult';

export interface StudentEnrollmentItem {
  id: string;
  class_id: string;
  class_code: string;
  course_code: string;
  course_name: string;
  start_date: string;
  schedule_text: string | null;
  class_status: ClassStatus;
  applied_fee: number;
  discount_percent: number;
  amount_due: number;
  created_at: string;
}

export interface StudentListItem extends Student {
  age: number;
  is_minor: boolean;
  active_guardian_count: number;
  total_guardian_count: number;
  needs_guardian: boolean;
  enrollment_count: number;
}

export interface StudentDetail extends StudentListItem {
  guardians: Guardian[];
  enrollments: StudentEnrollmentItem[];
}

export type StudentListResult =
  | PaginatedResult<StudentListItem>
  | PaginatedResult<CashierStudent>;

export type StudentDetailResult = StudentDetail | CashierStudent;

export interface CreateStudentInput {
  studentCode: string | null;
  fullName: string;
  dateOfBirth: string;
  phone: string | null;
  email: string | null;
}

export interface UpdateStudentInput {
  studentCode?: string;
  fullName?: string;
  dateOfBirth?: string;
  phone?: string | null;
  email?: string | null;
}

export interface ListStudentsParams {
  page: number;
  pageSize: number;
  search?: string;
  ageGroup?: StudentAgeGroupFilter;
  referenceDate?: Date;
}

export type StudentValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export class StudentServiceError extends Error {
  readonly code: ErrorCode;
  readonly field?: string;
  readonly overrideMessage?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'StudentServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

const ALL_CLASS_STATUSES: readonly ClassStatus[] = [
  'preparing',
  'enrolling',
  'in_progress',
  'completed',
  'cancelled',
];

const STUDENT_READ_ROLES: readonly UserRole[] = [
  'advisor',
  'academic',
  'cashier',
];

const STUDENT_CODE_REGEX = /^[A-Z0-9._-]+$/;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const PHONE_CHAR_REGEX = /^[0-9+\-.\s()]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const MAX_STUDENT_CODE_LENGTH = 50;
const MAX_FULL_NAME_LENGTH = 200;
const MAX_PHONE_LENGTH = 30;
const MAX_EMAIL_LENGTH = 254;
const MIN_BIRTH_YEAR = 1900;
const MAX_AUTO_CODE_ATTEMPTS = 3;

const STUDENT_COLUMNS =
  'id, student_code, full_name, date_of_birth, phone, email, created_by, created_at, updated_at';

const CASHIER_STUDENT_COLUMNS = 'id, student_code, full_name, phone';

const GUARDIAN_COLUMNS =
  'id, student_id, full_name, relationship, phone, email, is_active, created_at, updated_at';

const STUDENT_ENROLLMENT_COLUMNS =
  'id, class_id, applied_fee, discount_percent, amount_due, created_at, classes(code, start_date, schedule_text, status, courses(code, name))';

function failValidation<T>(
  message: string,
  field?: string,
  code: ErrorCode = 'VALIDATION_ERROR'
): StudentValidationResult<T> {
  return { ok: false, code, message, field };
}

function parseJsonObject(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null;
  }
  return body as Record<string, unknown>;
}

function pickField(
  record: Record<string, unknown>,
  snakeKey: string,
  camelKey?: string
): unknown {
  if (record[snakeKey] !== undefined) {
    return record[snakeKey];
  }
  if (camelKey && record[camelKey] !== undefined) {
    return record[camelKey];
  }
  return undefined;
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function getVietnamDateParts(referenceDate: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  isoDate: string;
} {
  const isoDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(referenceDate);

  const [year, month, day] = isoDate.split('-').map(Number);
  return { year, month, day, isoDate };
}

/**
 * Mốc ngày sinh lớn nhất để một học viên được tính là đủ 18 tuổi tại Việt Nam (`dob <= cutoff`).
 * Khớp 100% với `calculateAgeInVietnam(dob, referenceDate) >= 18`, xử lý ngày 29/02 bằng cách kẹp cuối tháng.
 */
export function getAdultCutoffDateInVietnam(
  referenceDate: Date = new Date()
): string {
  const { year, month, day } = getVietnamDateParts(referenceDate);
  const cutoffYear = year - 18;
  const maxDayInMonth = new Date(Date.UTC(cutoffYear, month, 0)).getUTCDate();
  const cutoffDay = Math.min(day, maxDayInMonth);
  return `${cutoffYear}-${padTwo(month)}-${padTwo(cutoffDay)}`;
}

export function isValidIsoCalendarDate(value: string): boolean {
  const match = ISO_DATE_REGEX.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

export function parseAgeGroupFilter(
  raw: string | null
): { ok: true; value: StudentAgeGroupFilter | undefined } | { ok: false } {
  if (raw === null) {
    return { ok: true, value: undefined };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === '' || normalized === 'all') {
    return { ok: true, value: undefined };
  }
  if (normalized === 'minor' || normalized === 'under18') {
    return { ok: true, value: 'minor' };
  }
  if (normalized === 'adult' || normalized === '18plus') {
    return { ok: true, value: 'adult' };
  }
  return { ok: false };
}

export function validateDateOfBirth(
  value: unknown,
  referenceDate: Date = new Date()
): StudentValidationResult<string> {
  if (typeof value !== 'string') {
    return failValidation(
      'Vui lòng chọn ngày sinh hợp lệ (YYYY-MM-DD)',
      'date_of_birth'
    );
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return failValidation('Vui lòng nhập ngày sinh học viên', 'date_of_birth');
  }

  if (!isValidIsoCalendarDate(trimmed)) {
    return failValidation(
      'Ngày sinh không tồn tại hoặc sai định dạng YYYY-MM-DD',
      'date_of_birth'
    );
  }

  const year = Number(trimmed.slice(0, 4));
  if (year < MIN_BIRTH_YEAR) {
    return failValidation(
      `Năm sinh phải từ ${MIN_BIRTH_YEAR} trở đi`,
      'date_of_birth'
    );
  }

  const todayVn = getVietnamDateParts(referenceDate).isoDate;
  if (trimmed > todayVn) {
    return failValidation(
      'Ngày sinh không được lớn hơn ngày hiện tại',
      'date_of_birth'
    );
  }

  return { ok: true, data: trimmed };
}

function validateFullName(value: unknown): StudentValidationResult<string> {
  if (typeof value !== 'string') {
    return failValidation('Họ và tên học viên không hợp lệ', 'full_name');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return failValidation('Vui lòng nhập họ và tên học viên', 'full_name');
  }
  if (trimmed.length > MAX_FULL_NAME_LENGTH) {
    return failValidation(
      `Họ và tên học viên không được vượt quá ${MAX_FULL_NAME_LENGTH} ký tự`,
      'full_name'
    );
  }
  return { ok: true, data: trimmed };
}

function validateStudentCode(
  value: unknown,
  options: { required: boolean }
): StudentValidationResult<string | null> {
  if (value === undefined || value === null) {
    if (options.required) {
      return failValidation('Vui lòng nhập mã học viên', 'student_code');
    }
    return { ok: true, data: null };
  }

  if (typeof value !== 'string') {
    return failValidation('Mã học viên không hợp lệ', 'student_code');
  }

  const normalized = value.trim().toUpperCase();
  if (normalized.length === 0) {
    if (options.required) {
      return failValidation('Vui lòng nhập mã học viên', 'student_code');
    }
    return { ok: true, data: null };
  }

  if (normalized.length > MAX_STUDENT_CODE_LENGTH) {
    return failValidation(
      `Mã học viên không được vượt quá ${MAX_STUDENT_CODE_LENGTH} ký tự`,
      'student_code'
    );
  }

  if (!STUDENT_CODE_REGEX.test(normalized)) {
    return failValidation(
      'Mã học viên chỉ gồm chữ cái không dấu, số và ký tự . _ -',
      'student_code'
    );
  }

  return { ok: true, data: normalized };
}

function validateOptionalPhone(
  value: unknown
): StudentValidationResult<string | null> {
  if (value === undefined || value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== 'string') {
    return failValidation('Số điện thoại không hợp lệ', 'phone');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { ok: true, data: null };
  }
  if (trimmed.length > MAX_PHONE_LENGTH) {
    return failValidation(
      `Số điện thoại không được vượt quá ${MAX_PHONE_LENGTH} ký tự`,
      'phone'
    );
  }
  if (!PHONE_CHAR_REGEX.test(trimmed)) {
    return failValidation(
      'Số điện thoại chỉ được chứa chữ số, dấu +, -, ., dấu ngoặc hoặc khoảng trắng',
      'phone'
    );
  }
  const digitCount = trimmed.replace(/\D/g, '').length;
  if (digitCount < 9 || digitCount > 15) {
    return failValidation(
      'Số điện thoại phải gồm từ 9 đến 15 chữ số',
      'phone'
    );
  }
  return { ok: true, data: trimmed };
}

function validateOptionalEmail(
  value: unknown
): StudentValidationResult<string | null> {
  if (value === undefined || value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== 'string') {
    return failValidation(
      'Nhập địa chỉ email đầy đủ, ví dụ hocvien@example.com',
      'email'
    );
  }
  const trimmed = value.trim().toLowerCase();
  if (trimmed.length === 0) {
    return { ok: true, data: null };
  }
  if (trimmed.length > MAX_EMAIL_LENGTH) {
    return failValidation(
      `Email không được vượt quá ${MAX_EMAIL_LENGTH} ký tự`,
      'email'
    );
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return failValidation(
      'Nhập địa chỉ email đầy đủ, ví dụ hocvien@example.com',
      'email'
    );
  }
  return { ok: true, data: trimmed };
}

export function validateCreateStudentPayload(
  body: unknown,
  referenceDate: Date = new Date()
): StudentValidationResult<CreateStudentInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu tạo học viên phải là đối tượng JSON hợp lệ'
    );
  }

  const rawCode = pickField(record, 'student_code', 'studentCode');
  const codeRes = validateStudentCode(rawCode, { required: false });
  if (!codeRes.ok) {
    return codeRes;
  }

  const rawFullName = pickField(record, 'full_name', 'fullName');
  const fullNameRes = validateFullName(rawFullName);
  if (!fullNameRes.ok) {
    return fullNameRes;
  }

  const rawDob = pickField(record, 'date_of_birth', 'dateOfBirth');
  const dobRes = validateDateOfBirth(rawDob, referenceDate);
  if (!dobRes.ok) {
    return dobRes;
  }

  const phoneRes = validateOptionalPhone(record.phone);
  if (!phoneRes.ok) {
    return phoneRes;
  }

  const emailRes = validateOptionalEmail(record.email);
  if (!emailRes.ok) {
    return emailRes;
  }

  return {
    ok: true,
    data: {
      studentCode: codeRes.data,
      fullName: fullNameRes.data,
      dateOfBirth: dobRes.data,
      phone: phoneRes.data,
      email: emailRes.data,
    },
  };
}

export function validateUpdateStudentPayload(
  body: unknown,
  referenceDate: Date = new Date()
): StudentValidationResult<UpdateStudentInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu cập nhật học viên phải là đối tượng JSON hợp lệ'
    );
  }

  const patch: UpdateStudentInput = {};
  let hasField = false;

  const rawCode = pickField(record, 'student_code', 'studentCode');
  if (rawCode !== undefined) {
    hasField = true;
    const codeRes = validateStudentCode(rawCode, { required: true });
    if (!codeRes.ok || codeRes.data === null) {
      return codeRes.ok
        ? failValidation('Vui lòng nhập mã học viên', 'student_code')
        : codeRes;
    }
    patch.studentCode = codeRes.data;
  }

  const rawFullName = pickField(record, 'full_name', 'fullName');
  if (rawFullName !== undefined) {
    hasField = true;
    const fullNameRes = validateFullName(rawFullName);
    if (!fullNameRes.ok) {
      return fullNameRes;
    }
    patch.fullName = fullNameRes.data;
  }

  const rawDob = pickField(record, 'date_of_birth', 'dateOfBirth');
  if (rawDob !== undefined) {
    hasField = true;
    const dobRes = validateDateOfBirth(rawDob, referenceDate);
    if (!dobRes.ok) {
      return dobRes;
    }
    patch.dateOfBirth = dobRes.data;
  }

  if (record.phone !== undefined) {
    hasField = true;
    const phoneRes = validateOptionalPhone(record.phone);
    if (!phoneRes.ok) {
      return phoneRes;
    }
    patch.phone = phoneRes.data;
  }

  if (record.email !== undefined) {
    hasField = true;
    const emailRes = validateOptionalEmail(record.email);
    if (!emailRes.ok) {
      return emailRes;
    }
    patch.email = emailRes.data;
  }

  if (!hasField) {
    return failValidation('Cần cung cấp ít nhất một trường để cập nhật');
  }

  return { ok: true, data: patch };
}

export function mapStudentDbError(error: {
  message?: string | null;
  code?: string | null;
  details?: string | null;
}): StudentServiceError {
  switch (error.code) {
    case '42501':
      return new StudentServiceError('FORBIDDEN');
    case '23505':
      return new StudentServiceError(
        'CONFLICT',
        'Mã học viên đã tồn tại',
        'student_code'
      );
    case '22P02':
    case '23514':
    case '22007':
    case '22008':
      return new StudentServiceError('VALIDATION_ERROR');
    case 'PGRST116':
      return new StudentServiceError('NOT_FOUND', 'Không tìm thấy học viên');
    default:
      return new StudentServiceError('INTERNAL_ERROR');
  }
}

export function normalizeStudentRow(row: unknown): Student {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new StudentServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    typeof record.student_code !== 'string' ||
    typeof record.full_name !== 'string' ||
    typeof record.date_of_birth !== 'string' ||
    typeof record.created_at !== 'string' ||
    typeof record.updated_at !== 'string'
  ) {
    throw new StudentServiceError('INTERNAL_ERROR');
  }

  return {
    id: record.id,
    student_code: record.student_code,
    full_name: record.full_name,
    date_of_birth: record.date_of_birth,
    phone: typeof record.phone === 'string' ? record.phone : null,
    email: typeof record.email === 'string' ? record.email : null,
    created_by: typeof record.created_by === 'string' ? record.created_by : null,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

export function normalizeCashierStudentRow(row: unknown): CashierStudent {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new StudentServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    typeof record.student_code !== 'string' ||
    typeof record.full_name !== 'string'
  ) {
    throw new StudentServiceError('INTERNAL_ERROR');
  }

  return {
    id: record.id,
    student_code: record.student_code,
    full_name: record.full_name,
    phone: typeof record.phone === 'string' ? record.phone : null,
  };
}

export function normalizeGuardianRow(row: unknown): Guardian {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new StudentServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    typeof record.student_id !== 'string' ||
    typeof record.full_name !== 'string' ||
    typeof record.relationship !== 'string' ||
    typeof record.phone !== 'string' ||
    typeof record.is_active !== 'boolean' ||
    typeof record.created_at !== 'string' ||
    typeof record.updated_at !== 'string'
  ) {
    throw new StudentServiceError('INTERNAL_ERROR');
  }

  return {
    id: record.id,
    student_id: record.student_id,
    full_name: record.full_name,
    relationship: record.relationship,
    phone: record.phone,
    email: typeof record.email === 'string' ? record.email : null,
    is_active: record.is_active,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

export function normalizeStudentEnrollmentRow(
  row: unknown
): StudentEnrollmentItem {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new StudentServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  const appliedFee = Number(record.applied_fee);
  const discountPercent = Number(record.discount_percent);
  const amountDue = Number(record.amount_due);

  const rawClass = Array.isArray(record.classes)
    ? record.classes[0]
    : record.classes;
  const classRel =
    rawClass && typeof rawClass === 'object'
      ? (rawClass as Record<string, unknown>)
      : null;

  const rawCourse = classRel
    ? Array.isArray(classRel.courses)
      ? classRel.courses[0]
      : classRel.courses
    : null;
  const courseRel =
    rawCourse && typeof rawCourse === 'object'
      ? (rawCourse as Record<string, unknown>)
      : null;

  if (
    typeof record.id !== 'string' ||
    typeof record.class_id !== 'string' ||
    typeof record.created_at !== 'string' ||
    !Number.isFinite(appliedFee) ||
    !Number.isFinite(discountPercent) ||
    !Number.isFinite(amountDue) ||
    !classRel ||
    typeof classRel.code !== 'string' ||
    typeof classRel.start_date !== 'string' ||
    typeof classRel.status !== 'string' ||
    !(ALL_CLASS_STATUSES as readonly string[]).includes(classRel.status)
  ) {
    throw new StudentServiceError('INTERNAL_ERROR');
  }

  return {
    id: record.id,
    class_id: record.class_id,
    class_code: classRel.code,
    course_code:
      courseRel && typeof courseRel.code === 'string' ? courseRel.code : '',
    course_name:
      courseRel && typeof courseRel.name === 'string' ? courseRel.name : '',
    start_date: classRel.start_date,
    schedule_text:
      typeof classRel.schedule_text === 'string'
        ? classRel.schedule_text
        : null,
    class_status: classRel.status as ClassStatus,
    applied_fee: appliedFee,
    discount_percent: discountPercent,
    amount_due: amountDue,
    created_at: record.created_at,
  };
}

function buildPaginationMeta(page: number, pageSize: number, total: number) {
  return {
    page,
    pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
  };
}

function enrichStudentListItem(
  student: Student,
  guardianCounts: { active: number; total: number },
  enrollmentCount: number,
  referenceDate: Date
): StudentListItem {
  const computedAge = calculateAgeInVietnam(
    student.date_of_birth,
    referenceDate
  );
  const age = Number.isFinite(computedAge) ? computedAge : 0;
  const isMinor = age < 18;

  return {
    ...student,
    age,
    is_minor: isMinor,
    active_guardian_count: guardianCounts.active,
    total_guardian_count: guardianCounts.total,
    needs_guardian: isMinor && guardianCounts.active === 0,
    enrollment_count: enrollmentCount,
  };
}

function assertReadableRole(role: UserRole): void {
  if (!STUDENT_READ_ROLES.includes(role)) {
    throw new StudentServiceError('FORBIDDEN');
  }
}

export async function generateNextStudentCode(
  supabase: SupabaseClient,
  referenceDate: Date = new Date()
): Promise<string> {
  const { year } = getVietnamDateParts(referenceDate);
  const prefix = `HV-${year}-`;

  const { data, error } = await supabase
    .from('students')
    .select('student_code')
    .like('student_code', `${prefix}%`)
    .order('student_code', { ascending: false })
    .limit(50);

  if (error) {
    throw mapStudentDbError(error);
  }

  let maxSeq = 0;
  const seqPattern = new RegExp(`^HV-${year}-(\\d+)$`);
  for (const row of data ?? []) {
    const code = (row as { student_code?: unknown }).student_code;
    if (typeof code !== 'string') {
      continue;
    }
    const match = seqPattern.exec(code.trim().toUpperCase());
    if (!match) {
      continue;
    }
    const parsed = Number(match[1]);
    if (Number.isInteger(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }

  const nextSeq = maxSeq + 1;
  return `${prefix}${String(nextSeq).padStart(3, '0')}`;
}

export async function listStudents(
  supabase: SupabaseClient,
  role: UserRole,
  params: ListStudentsParams
): Promise<StudentListResult> {
  assertReadableRole(role);

  const page = Math.max(1, Math.floor(params.page));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const term = params.search ? sanitizePostgrestSearch(params.search) : '';

  if (role === 'cashier') {
    if (params.ageGroup) {
      throw new StudentServiceError(
        'FORBIDDEN',
        'Thu ngân không có quyền lọc theo nhóm tuổi',
        'age_group'
      );
    }

    let query = supabase
      .from('cashier_students')
      .select(CASHIER_STUDENT_COLUMNS, { count: 'exact' });

    if (term) {
      query = query.or(
        `student_code.ilike.%${term}%,full_name.ilike.%${term}%,phone.ilike.%${term}%`
      );
    }

    const { data, count, error } = await query
      .order('student_code', { ascending: true })
      .order('full_name', { ascending: true })
      .range(from, to);

    if (error) {
      throw mapStudentDbError(error);
    }

    const items = (data ?? []).map((row) => normalizeCashierStudentRow(row));
    const total = typeof count === 'number' ? count : items.length;
    return {
      items,
      pagination: buildPaginationMeta(page, pageSize, total),
    };
  }

  const referenceDate = params.referenceDate ?? new Date();
  let query = supabase
    .from('students')
    .select(STUDENT_COLUMNS, { count: 'exact' });

  if (params.ageGroup) {
    const adultCutoff = getAdultCutoffDateInVietnam(referenceDate);
    if (params.ageGroup === 'minor') {
      query = query.gt('date_of_birth', adultCutoff);
    } else {
      query = query.lte('date_of_birth', adultCutoff);
    }
  }

  if (term) {
    query = query.or(
      `student_code.ilike.%${term}%,full_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%`
    );
  }

  const { data, count, error } = await query
    .order('student_code', { ascending: true })
    .order('full_name', { ascending: true })
    .range(from, to);

  if (error) {
    throw mapStudentDbError(error);
  }

  const students = (data ?? []).map((row) => normalizeStudentRow(row));
  const guardianCounts = new Map<string, { active: number; total: number }>();
  const enrollmentCounts = new Map<string, number>();

  if (students.length > 0) {
    const studentIds = students.map((item) => item.id);

    const [guardiansRes, enrollmentsRes] = await Promise.all([
      supabase
        .from('guardians')
        .select('student_id, is_active')
        .in('student_id', studentIds),
      supabase
        .from('enrollments')
        .select('student_id')
        .in('student_id', studentIds),
    ]);

    if (guardiansRes.error) {
      throw mapStudentDbError(guardiansRes.error);
    }
    if (enrollmentsRes.error) {
      throw mapStudentDbError(enrollmentsRes.error);
    }

    for (const row of guardiansRes.data ?? []) {
      const rec = row as { student_id?: unknown; is_active?: unknown };
      if (typeof rec.student_id !== 'string') {
        continue;
      }
      const prev = guardianCounts.get(rec.student_id) ?? {
        active: 0,
        total: 0,
      };
      prev.total += 1;
      if (rec.is_active === true) {
        prev.active += 1;
      }
      guardianCounts.set(rec.student_id, prev);
    }

    for (const row of enrollmentsRes.data ?? []) {
      const rec = row as { student_id?: unknown };
      if (typeof rec.student_id !== 'string') {
        continue;
      }
      enrollmentCounts.set(
        rec.student_id,
        (enrollmentCounts.get(rec.student_id) ?? 0) + 1
      );
    }
  }

  const items: StudentListItem[] = students.map((student) =>
    enrichStudentListItem(
      student,
      guardianCounts.get(student.id) ?? { active: 0, total: 0 },
      enrollmentCounts.get(student.id) ?? 0,
      referenceDate
    )
  );

  const total = typeof count === 'number' ? count : items.length;
  return {
    items,
    pagination: buildPaginationMeta(page, pageSize, total),
  };
}

export async function getStudentById(
  supabase: SupabaseClient,
  role: UserRole,
  id: string,
  referenceDate: Date = new Date()
): Promise<StudentDetailResult> {
  assertReadableRole(role);

  if (role === 'cashier') {
    const { data, error } = await supabase
      .from('cashier_students')
      .select(CASHIER_STUDENT_COLUMNS)
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw mapStudentDbError(error);
    }
    if (!data) {
      throw new StudentServiceError('NOT_FOUND', 'Không tìm thấy học viên');
    }

    return normalizeCashierStudentRow(data);
  }

  const { data: studentRow, error: studentError } = await supabase
    .from('students')
    .select(STUDENT_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (studentError) {
    throw mapStudentDbError(studentError);
  }
  if (!studentRow) {
    throw new StudentServiceError('NOT_FOUND', 'Không tìm thấy học viên');
  }

  const student = normalizeStudentRow(studentRow);

  const [guardiansRes, enrollmentsRes] = await Promise.all([
    supabase
      .from('guardians')
      .select(GUARDIAN_COLUMNS)
      .eq('student_id', id)
      .order('is_active', { ascending: false })
      .order('created_at', { ascending: true }),
    supabase
      .from('enrollments')
      .select(STUDENT_ENROLLMENT_COLUMNS)
      .eq('student_id', id)
      .order('created_at', { ascending: false }),
  ]);

  if (guardiansRes.error) {
    throw mapStudentDbError(guardiansRes.error);
  }
  if (enrollmentsRes.error) {
    throw mapStudentDbError(enrollmentsRes.error);
  }

  const guardians = (guardiansRes.data ?? []).map((row) =>
    normalizeGuardianRow(row)
  );
  const enrollments = (enrollmentsRes.data ?? []).map((row) =>
    normalizeStudentEnrollmentRow(row)
  );

  const activeGuardianCount = guardians.filter((item) => item.is_active).length;

  return {
    ...enrichStudentListItem(
      student,
      { active: activeGuardianCount, total: guardians.length },
      enrollments.length,
      referenceDate
    ),
    guardians,
    enrollments,
  };
}

export async function createStudent(
  supabase: SupabaseClient,
  input: CreateStudentInput,
  createdBy: string | null = null,
  referenceDate: Date = new Date()
): Promise<Student> {
  if (input.studentCode !== null) {
    const { data, error } = await supabase
      .from('students')
      .insert({
        student_code: input.studentCode,
        full_name: input.fullName,
        date_of_birth: input.dateOfBirth,
        phone: input.phone,
        email: input.email,
        created_by: createdBy,
      })
      .select(STUDENT_COLUMNS)
      .single();

    if (error) {
      throw mapStudentDbError(error);
    }

    return normalizeStudentRow(data);
  }

  let candidateCode = await generateNextStudentCode(supabase, referenceDate);
  let lastError: { message?: string | null; code?: string | null; details?: string | null } | null =
    null;

  for (let attempt = 0; attempt < MAX_AUTO_CODE_ATTEMPTS; attempt += 1) {
    const { data, error } = await supabase
      .from('students')
      .insert({
        student_code: candidateCode,
        full_name: input.fullName,
        date_of_birth: input.dateOfBirth,
        phone: input.phone,
        email: input.email,
        created_by: createdBy,
      })
      .select(STUDENT_COLUMNS)
      .single();

    if (!error) {
      return normalizeStudentRow(data);
    }

    lastError = error;
    if (error.code !== '23505') {
      throw mapStudentDbError(error);
    }

    const seqMatch = /^(.+-)(\d+)$/.exec(candidateCode);
    if (seqMatch) {
      const nextNum = Number(seqMatch[2]) + 1;
      candidateCode = `${seqMatch[1]}${String(nextNum).padStart(seqMatch[2].length, '0')}`;
    } else {
      candidateCode = await generateNextStudentCode(supabase, referenceDate);
    }
  }

  throw mapStudentDbError(lastError ?? { code: '23505' });
}

export async function updateStudent(
  supabase: SupabaseClient,
  id: string,
  input: UpdateStudentInput
): Promise<Student> {
  const patch: Record<string, unknown> = {};
  if (input.studentCode !== undefined) {
    patch.student_code = input.studentCode;
  }
  if (input.fullName !== undefined) {
    patch.full_name = input.fullName;
  }
  if (input.dateOfBirth !== undefined) {
    patch.date_of_birth = input.dateOfBirth;
  }
  if (input.phone !== undefined) {
    patch.phone = input.phone;
  }
  if (input.email !== undefined) {
    patch.email = input.email;
  }

  const { data, error } = await supabase
    .from('students')
    .update(patch)
    .eq('id', id)
    .select(STUDENT_COLUMNS)
    .maybeSingle();

  if (error) {
    throw mapStudentDbError(error);
  }
  if (!data) {
    throw new StudentServiceError('NOT_FOUND', 'Không tìm thấy học viên');
  }

  return normalizeStudentRow(data);
}
