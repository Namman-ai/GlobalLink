import type { SupabaseClient } from '@supabase/supabase-js';
import {
  parseActiveFilter,
  sanitizePostgrestSearch,
} from '@/services/catalog.service';
import type { ErrorCode, PaginatedResult } from '@/types/api';
import type { ClassStatus, Teacher } from '@/types/database';

export { parseActiveFilter, sanitizePostgrestSearch };

export interface TeacherListItem extends Teacher {
  active_class_count: number;
  total_class_count: number;
}

export interface TeacherAssignedClass {
  id: string;
  code: string;
  course_id: string;
  course_code: string;
  course_name: string;
  start_date: string;
  max_students: number;
  schedule_text: string | null;
  status: ClassStatus;
}

export interface TeacherDetail extends TeacherListItem {
  classes: TeacherAssignedClass[];
}

export interface CreateTeacherInput {
  fullName: string;
  phone: string | null;
  email: string | null;
  expertise: string | null;
  isActive: boolean;
}

export interface UpdateTeacherInput {
  fullName?: string;
  phone?: string | null;
  email?: string | null;
  expertise?: string | null;
  isActive?: boolean;
}

export interface ListTeachersParams {
  page: number;
  pageSize: number;
  search?: string;
  isActive?: boolean;
}

export type TeacherValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export class TeacherServiceError extends Error {
  readonly code: ErrorCode;
  readonly field?: string;
  readonly overrideMessage?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'TeacherServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

export const ACTIVE_CLASS_STATUSES: readonly ClassStatus[] = [
  'preparing',
  'enrolling',
  'in_progress',
];

const ALL_CLASS_STATUSES: readonly ClassStatus[] = [
  'preparing',
  'enrolling',
  'in_progress',
  'completed',
  'cancelled',
];

const MAX_FULL_NAME_LENGTH = 200;
const MAX_PHONE_LENGTH = 30;
const MAX_EMAIL_LENGTH = 254;
const MAX_EXPERTISE_LENGTH = 500;
const PHONE_CHAR_REGEX = /^[0-9+\-.\s()]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const TEACHER_COLUMNS =
  'id, full_name, phone, email, expertise, is_active, created_at, updated_at';

const TEACHER_CLASSES_COLUMNS =
  'id, code, course_id, start_date, max_students, schedule_text, status, courses(code, name)';

function failValidation<T>(
  message: string,
  field?: string,
  code: ErrorCode = 'VALIDATION_ERROR'
): TeacherValidationResult<T> {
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

function validateFullName(value: unknown): TeacherValidationResult<string> {
  if (typeof value !== 'string') {
    return failValidation('Họ và tên giáo viên không hợp lệ', 'full_name');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return failValidation('Vui lòng nhập họ và tên giáo viên', 'full_name');
  }
  if (trimmed.length > MAX_FULL_NAME_LENGTH) {
    return failValidation(
      `Họ và tên giáo viên không được vượt quá ${MAX_FULL_NAME_LENGTH} ký tự`,
      'full_name'
    );
  }
  return { ok: true, data: trimmed };
}

function validateOptionalPhone(
  value: unknown
): TeacherValidationResult<string | null> {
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
): TeacherValidationResult<string | null> {
  if (value === undefined || value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== 'string') {
    return failValidation(
      'Nhập địa chỉ email đầy đủ, ví dụ ngoclan@example.com',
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
      'Nhập địa chỉ email đầy đủ, ví dụ ngoclan@example.com',
      'email'
    );
  }
  return { ok: true, data: trimmed };
}

function validateOptionalExpertise(
  value: unknown
): TeacherValidationResult<string | null> {
  if (value === undefined || value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== 'string') {
    return failValidation('Chuyên môn giảng dạy không hợp lệ', 'expertise');
  }
  const trimmed = value.trim();
  if (trimmed.length > MAX_EXPERTISE_LENGTH) {
    return failValidation(
      `Chuyên môn giảng dạy không được vượt quá ${MAX_EXPERTISE_LENGTH} ký tự`,
      'expertise'
    );
  }
  return { ok: true, data: trimmed.length > 0 ? trimmed : null };
}

function validateBooleanFlag(
  value: unknown,
  field: string
): TeacherValidationResult<boolean> {
  if (typeof value !== 'boolean') {
    return failValidation('Trạng thái làm việc phải là giá trị đúng/sai', field);
  }
  return { ok: true, data: value };
}

export function validateCreateTeacherPayload(
  body: unknown
): TeacherValidationResult<CreateTeacherInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu tạo giáo viên phải là đối tượng JSON hợp lệ'
    );
  }

  const rawFullName = pickField(record, 'full_name', 'fullName');
  const fullNameRes = validateFullName(rawFullName);
  if (!fullNameRes.ok) {
    return fullNameRes;
  }

  const phoneRes = validateOptionalPhone(record.phone);
  if (!phoneRes.ok) {
    return phoneRes;
  }

  const emailRes = validateOptionalEmail(record.email);
  if (!emailRes.ok) {
    return emailRes;
  }

  const expertiseRes = validateOptionalExpertise(record.expertise);
  if (!expertiseRes.ok) {
    return expertiseRes;
  }

  const rawActive = pickField(record, 'is_active', 'isActive');
  let isActive = true;
  if (rawActive !== undefined) {
    const activeRes = validateBooleanFlag(rawActive, 'is_active');
    if (!activeRes.ok) {
      return activeRes;
    }
    isActive = activeRes.data;
  }

  return {
    ok: true,
    data: {
      fullName: fullNameRes.data,
      phone: phoneRes.data,
      email: emailRes.data,
      expertise: expertiseRes.data,
      isActive,
    },
  };
}

export function validateUpdateTeacherPayload(
  body: unknown
): TeacherValidationResult<UpdateTeacherInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu cập nhật giáo viên phải là đối tượng JSON hợp lệ'
    );
  }

  const patch: UpdateTeacherInput = {};
  let hasField = false;

  const rawFullName = pickField(record, 'full_name', 'fullName');
  if (rawFullName !== undefined) {
    hasField = true;
    const fullNameRes = validateFullName(rawFullName);
    if (!fullNameRes.ok) {
      return fullNameRes;
    }
    patch.fullName = fullNameRes.data;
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

  if (record.expertise !== undefined) {
    hasField = true;
    const expertiseRes = validateOptionalExpertise(record.expertise);
    if (!expertiseRes.ok) {
      return expertiseRes;
    }
    patch.expertise = expertiseRes.data;
  }

  const rawActive = pickField(record, 'is_active', 'isActive');
  if (rawActive !== undefined) {
    hasField = true;
    const activeRes = validateBooleanFlag(rawActive, 'is_active');
    if (!activeRes.ok) {
      return activeRes;
    }
    patch.isActive = activeRes.data;
  }

  if (!hasField) {
    return failValidation('Cần cung cấp ít nhất một trường để cập nhật');
  }

  return { ok: true, data: patch };
}

export function mapTeacherDbError(error: {
  message?: string | null;
  code?: string | null;
  details?: string | null;
}): TeacherServiceError {
  switch (error.code) {
    case '42501':
      return new TeacherServiceError('FORBIDDEN');
    case '23505':
      return new TeacherServiceError('CONFLICT', 'Dữ liệu giáo viên bị trùng');
    case '22P02':
    case '23514':
      return new TeacherServiceError('VALIDATION_ERROR');
    case 'PGRST116':
      return new TeacherServiceError('NOT_FOUND', 'Không tìm thấy giáo viên');
    default:
      return new TeacherServiceError('INTERNAL_ERROR');
  }
}

export function normalizeTeacherRow(row: unknown): Teacher {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new TeacherServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    typeof record.full_name !== 'string' ||
    typeof record.is_active !== 'boolean' ||
    typeof record.created_at !== 'string' ||
    typeof record.updated_at !== 'string'
  ) {
    throw new TeacherServiceError('INTERNAL_ERROR');
  }

  return {
    id: record.id,
    full_name: record.full_name,
    phone: typeof record.phone === 'string' ? record.phone : null,
    email: typeof record.email === 'string' ? record.email : null,
    expertise: typeof record.expertise === 'string' ? record.expertise : null,
    is_active: record.is_active,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

export function normalizeAssignedClassRow(row: unknown): TeacherAssignedClass {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new TeacherServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  const maxStudents = Number(record.max_students);

  if (
    typeof record.id !== 'string' ||
    typeof record.code !== 'string' ||
    typeof record.course_id !== 'string' ||
    typeof record.start_date !== 'string' ||
    typeof record.status !== 'string' ||
    !(ALL_CLASS_STATUSES as readonly string[]).includes(record.status) ||
    !Number.isFinite(maxStudents)
  ) {
    throw new TeacherServiceError('INTERNAL_ERROR');
  }

  const rawCourse = Array.isArray(record.courses)
    ? record.courses[0]
    : record.courses;
  const courseRel =
    rawCourse && typeof rawCourse === 'object'
      ? (rawCourse as Record<string, unknown>)
      : null;

  return {
    id: record.id,
    code: record.code,
    course_id: record.course_id,
    course_code:
      courseRel && typeof courseRel.code === 'string' ? courseRel.code : '',
    course_name:
      courseRel && typeof courseRel.name === 'string' ? courseRel.name : '',
    start_date: record.start_date,
    max_students: maxStudents,
    schedule_text:
      typeof record.schedule_text === 'string' ? record.schedule_text : null,
    status: record.status as ClassStatus,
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

export async function listTeachers(
  supabase: SupabaseClient,
  params: ListTeachersParams
): Promise<PaginatedResult<TeacherListItem>> {
  const page = Math.max(1, Math.floor(params.page));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('teachers')
    .select(TEACHER_COLUMNS, { count: 'exact' });

  if (typeof params.isActive === 'boolean') {
    query = query.eq('is_active', params.isActive);
  }

  const term = params.search ? sanitizePostgrestSearch(params.search) : '';
  if (term) {
    query = query.or(
      `full_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%,expertise.ilike.%${term}%`
    );
  }

  const { data, count, error } = await query
    .order('is_active', { ascending: false })
    .order('full_name', { ascending: true })
    .range(from, to);

  if (error) {
    throw mapTeacherDbError(error);
  }

  const teachers = (data ?? []).map((row) => normalizeTeacherRow(row));
  const countsByTeacher = new Map<
    string,
    { active: number; total: number }
  >();

  if (teachers.length > 0) {
    const teacherIds = teachers.map((item) => item.id);
    const { data: classRows, error: classesError } = await supabase
      .from('classes')
      .select('teacher_id, status')
      .in('teacher_id', teacherIds);

    if (classesError) {
      throw mapTeacherDbError(classesError);
    }

    for (const row of classRows ?? []) {
      const rec = row as { teacher_id?: unknown; status?: unknown };
      if (typeof rec.teacher_id !== 'string') {
        continue;
      }
      const prev = countsByTeacher.get(rec.teacher_id) ?? {
        active: 0,
        total: 0,
      };
      prev.total += 1;
      if (
        typeof rec.status === 'string' &&
        (ACTIVE_CLASS_STATUSES as readonly string[]).includes(rec.status)
      ) {
        prev.active += 1;
      }
      countsByTeacher.set(rec.teacher_id, prev);
    }
  }

  const items: TeacherListItem[] = teachers.map((teacher) => {
    const counts = countsByTeacher.get(teacher.id) ?? {
      active: 0,
      total: 0,
    };
    return {
      ...teacher,
      active_class_count: counts.active,
      total_class_count: counts.total,
    };
  });

  const total = typeof count === 'number' ? count : items.length;
  return {
    items,
    pagination: buildPaginationMeta(page, pageSize, total),
  };
}

export async function getTeacherById(
  supabase: SupabaseClient,
  id: string
): Promise<TeacherDetail> {
  const { data: teacherRow, error: teacherError } = await supabase
    .from('teachers')
    .select(TEACHER_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (teacherError) {
    throw mapTeacherDbError(teacherError);
  }
  if (!teacherRow) {
    throw new TeacherServiceError('NOT_FOUND', 'Không tìm thấy giáo viên');
  }

  const teacher = normalizeTeacherRow(teacherRow);

  const { data: classRows, error: classesError } = await supabase
    .from('classes')
    .select(TEACHER_CLASSES_COLUMNS)
    .eq('teacher_id', id)
    .order('start_date', { ascending: false })
    .order('code', { ascending: true });

  if (classesError) {
    throw mapTeacherDbError(classesError);
  }

  const classes = (classRows ?? []).map((row) =>
    normalizeAssignedClassRow(row)
  );
  const activeClassCount = classes.filter((item) =>
    ACTIVE_CLASS_STATUSES.includes(item.status)
  ).length;

  return {
    ...teacher,
    active_class_count: activeClassCount,
    total_class_count: classes.length,
    classes,
  };
}

export async function createTeacher(
  supabase: SupabaseClient,
  input: CreateTeacherInput
): Promise<Teacher> {
  const { data, error } = await supabase
    .from('teachers')
    .insert({
      full_name: input.fullName,
      phone: input.phone,
      email: input.email,
      expertise: input.expertise,
      is_active: input.isActive,
    })
    .select(TEACHER_COLUMNS)
    .single();

  if (error) {
    throw mapTeacherDbError(error);
  }

  return normalizeTeacherRow(data);
}

export async function updateTeacher(
  supabase: SupabaseClient,
  id: string,
  input: UpdateTeacherInput
): Promise<Teacher> {
  const patch: Record<string, unknown> = {};
  if (input.fullName !== undefined) {
    patch.full_name = input.fullName;
  }
  if (input.phone !== undefined) {
    patch.phone = input.phone;
  }
  if (input.email !== undefined) {
    patch.email = input.email;
  }
  if (input.expertise !== undefined) {
    patch.expertise = input.expertise;
  }
  if (input.isActive !== undefined) {
    patch.is_active = input.isActive;
  }

  const { data, error } = await supabase
    .from('teachers')
    .update(patch)
    .eq('id', id)
    .select(TEACHER_COLUMNS)
    .maybeSingle();

  if (error) {
    throw mapTeacherDbError(error);
  }
  if (!data) {
    throw new TeacherServiceError('NOT_FOUND', 'Không tìm thấy giáo viên');
  }

  return normalizeTeacherRow(data);
}
