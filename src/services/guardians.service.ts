import type { SupabaseClient } from '@supabase/supabase-js';
import { calculateAgeInVietnam } from '@/lib/api/validators';
import type { ErrorCode } from '@/types/api';
import type { Guardian, UserRole } from '@/types/database';

export interface CreateGuardianInput {
  fullName: string;
  relationship: string;
  phone: string;
  email: string | null;
  isActive: boolean;
}

export interface UpdateGuardianInput {
  fullName?: string;
  relationship?: string;
  phone?: string;
  email?: string | null;
  isActive?: boolean;
}

export interface StudentGuardiansResult {
  student_id: string;
  items: Guardian[];
  active_count: number;
  total_count: number;
}

export type GuardianValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export class GuardianServiceError extends Error {
  readonly code: ErrorCode;
  readonly field?: string;
  readonly overrideMessage?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'GuardianServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

export const GUARDIAN_READ_ROLES: readonly UserRole[] = ['advisor', 'academic'];

const GUARDIAN_COLUMNS =
  'id, student_id, full_name, relationship, phone, email, is_active, created_at, updated_at';

const MAX_FULL_NAME_LENGTH = 200;
const MAX_RELATIONSHIP_LENGTH = 100;
const MAX_PHONE_LENGTH = 30;
const MAX_EMAIL_LENGTH = 254;
const PHONE_CHAR_REGEX = /^[0-9+\-.\s()]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function failValidation<T>(
  message: string,
  field?: string,
  code: ErrorCode = 'VALIDATION_ERROR'
): GuardianValidationResult<T> {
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

function validateRequiredText(
  value: unknown,
  options: {
    field: string;
    emptyMessage: string;
    invalidMessage: string;
    maxLength: number;
    maxLengthMessage: string;
  }
): GuardianValidationResult<string> {
  if (typeof value !== 'string') {
    return failValidation(options.invalidMessage, options.field);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return failValidation(options.emptyMessage, options.field);
  }
  if (trimmed.length > options.maxLength) {
    return failValidation(options.maxLengthMessage, options.field);
  }
  return { ok: true, data: trimmed };
}

function validateRequiredPhone(value: unknown): GuardianValidationResult<string> {
  if (typeof value !== 'string') {
    return failValidation('Vui lòng nhập số điện thoại người giám hộ', 'phone');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return failValidation('Vui lòng nhập số điện thoại người giám hộ', 'phone');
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
): GuardianValidationResult<string | null> {
  if (value === undefined || value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== 'string') {
    return failValidation(
      'Nhập địa chỉ email đầy đủ, ví dụ phuhuynh@example.com',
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
      'Nhập địa chỉ email đầy đủ, ví dụ phuhuynh@example.com',
      'email'
    );
  }
  return { ok: true, data: trimmed };
}

export function parseGuardianActiveFilter(
  raw: string | null
): { ok: true; value: boolean | undefined } | { ok: false } {
  if (raw === null) {
    return { ok: true, value: undefined };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === '' || normalized === 'all') {
    return { ok: true, value: undefined };
  }
  if (normalized === 'true' || normalized === 'active') {
    return { ok: true, value: true };
  }
  if (normalized === 'false' || normalized === 'inactive') {
    return { ok: true, value: false };
  }
  return { ok: false };
}

export function validateCreateGuardianPayload(
  body: unknown
): GuardianValidationResult<CreateGuardianInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu người giám hộ phải là đối tượng JSON hợp lệ'
    );
  }

  const rawFullName = pickField(record, 'full_name', 'fullName');
  const fullNameRes = validateRequiredText(rawFullName, {
    field: 'full_name',
    emptyMessage: 'Vui lòng nhập họ và tên người giám hộ',
    invalidMessage: 'Họ và tên người giám hộ không hợp lệ',
    maxLength: MAX_FULL_NAME_LENGTH,
    maxLengthMessage: `Họ và tên người giám hộ không được vượt quá ${MAX_FULL_NAME_LENGTH} ký tự`,
  });
  if (!fullNameRes.ok) {
    return fullNameRes;
  }

  const relationshipRes = validateRequiredText(record.relationship, {
    field: 'relationship',
    emptyMessage: 'Vui lòng nhập quan hệ với học viên',
    invalidMessage: 'Quan hệ với học viên không hợp lệ',
    maxLength: MAX_RELATIONSHIP_LENGTH,
    maxLengthMessage: `Quan hệ với học viên không được vượt quá ${MAX_RELATIONSHIP_LENGTH} ký tự`,
  });
  if (!relationshipRes.ok) {
    return relationshipRes;
  }

  const phoneRes = validateRequiredPhone(record.phone);
  if (!phoneRes.ok) {
    return phoneRes;
  }

  const emailRes = validateOptionalEmail(record.email);
  if (!emailRes.ok) {
    return emailRes;
  }

  const rawIsActive = pickField(record, 'is_active', 'isActive');
  if (rawIsActive !== undefined && typeof rawIsActive !== 'boolean') {
    return failValidation('Trạng thái hoạt động phải là kiểu boolean', 'is_active');
  }

  return {
    ok: true,
    data: {
      fullName: fullNameRes.data,
      relationship: relationshipRes.data,
      phone: phoneRes.data,
      email: emailRes.data,
      isActive: rawIsActive === undefined ? true : rawIsActive,
    },
  };
}

export function validateUpdateGuardianPayload(
  body: unknown
): GuardianValidationResult<UpdateGuardianInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu cập nhật người giám hộ phải là đối tượng JSON hợp lệ'
    );
  }

  const rawStudentId = pickField(record, 'student_id', 'studentId');
  if (rawStudentId !== undefined) {
    return failValidation(
      'Không thể chuyển người giám hộ sang học viên khác',
      'student_id'
    );
  }

  const patch: UpdateGuardianInput = {};
  let hasField = false;

  const rawFullName = pickField(record, 'full_name', 'fullName');
  if (rawFullName !== undefined) {
    hasField = true;
    const fullNameRes = validateRequiredText(rawFullName, {
      field: 'full_name',
      emptyMessage: 'Vui lòng nhập họ và tên người giám hộ',
      invalidMessage: 'Họ và tên người giám hộ không hợp lệ',
      maxLength: MAX_FULL_NAME_LENGTH,
      maxLengthMessage: `Họ và tên người giám hộ không được vượt quá ${MAX_FULL_NAME_LENGTH} ký tự`,
    });
    if (!fullNameRes.ok) {
      return fullNameRes;
    }
    patch.fullName = fullNameRes.data;
  }

  if (record.relationship !== undefined) {
    hasField = true;
    const relationshipRes = validateRequiredText(record.relationship, {
      field: 'relationship',
      emptyMessage: 'Vui lòng nhập quan hệ với học viên',
      invalidMessage: 'Quan hệ với học viên không hợp lệ',
      maxLength: MAX_RELATIONSHIP_LENGTH,
      maxLengthMessage: `Quan hệ với học viên không được vượt quá ${MAX_RELATIONSHIP_LENGTH} ký tự`,
    });
    if (!relationshipRes.ok) {
      return relationshipRes;
    }
    patch.relationship = relationshipRes.data;
  }

  if (record.phone !== undefined) {
    hasField = true;
    const phoneRes = validateRequiredPhone(record.phone);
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

  const rawIsActive = pickField(record, 'is_active', 'isActive');
  if (rawIsActive !== undefined) {
    hasField = true;
    if (typeof rawIsActive !== 'boolean') {
      return failValidation(
        'Trạng thái hoạt động phải là kiểu boolean',
        'is_active'
      );
    }
    patch.isActive = rawIsActive;
  }

  if (!hasField) {
    return failValidation('Cần cung cấp ít nhất một trường để cập nhật');
  }

  return { ok: true, data: patch };
}

export function mapGuardianDbError(error: {
  message?: string | null;
  code?: string | null;
  details?: string | null;
}): GuardianServiceError {
  if (
    error.code === 'P0001' ||
    error.message?.includes('LAST_GUARDIAN_REQUIRED') ||
    error.details?.includes('LAST_GUARDIAN_REQUIRED')
  ) {
    return new GuardianServiceError(
      'LAST_GUARDIAN_REQUIRED',
      undefined,
      'is_active'
    );
  }

  switch (error.code) {
    case '42501':
      return new GuardianServiceError('FORBIDDEN');
    case '23503':
      return new GuardianServiceError(
        'NOT_FOUND',
        'Không tìm thấy học viên',
        'student_id'
      );
    case '22P02':
    case '23514':
    case '23502':
      return new GuardianServiceError('VALIDATION_ERROR');
    case 'PGRST116':
      return new GuardianServiceError(
        'NOT_FOUND',
        'Không tìm thấy người giám hộ'
      );
    default:
      return new GuardianServiceError('INTERNAL_ERROR');
  }
}

export function normalizeGuardianRow(row: unknown): Guardian {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new GuardianServiceError('INTERNAL_ERROR');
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
    throw new GuardianServiceError('INTERNAL_ERROR');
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

function assertReadableRole(role: UserRole): void {
  if (!GUARDIAN_READ_ROLES.includes(role)) {
    throw new GuardianServiceError('FORBIDDEN');
  }
}

async function assertStudentExists(
  supabase: SupabaseClient,
  studentId: string
): Promise<void> {
  const { data, error } = await supabase
    .from('students')
    .select('id')
    .eq('id', studentId)
    .maybeSingle();

  if (error) {
    throw mapGuardianDbError(error);
  }
  if (!data) {
    throw new GuardianServiceError(
      'NOT_FOUND',
      'Không tìm thấy học viên',
      'student_id'
    );
  }
}

export async function listGuardiansByStudent(
  supabase: SupabaseClient,
  role: UserRole,
  studentId: string,
  options?: { isActive?: boolean }
): Promise<StudentGuardiansResult> {
  assertReadableRole(role);
  await assertStudentExists(supabase, studentId);

  const { data, error } = await supabase
    .from('guardians')
    .select(GUARDIAN_COLUMNS)
    .eq('student_id', studentId)
    .order('is_active', { ascending: false })
    .order('created_at', { ascending: true });

  if (error) {
    throw mapGuardianDbError(error);
  }

  const allGuardians = (data ?? []).map((row) => normalizeGuardianRow(row));
  const totalCount = allGuardians.length;
  const activeCount = allGuardians.filter((item) => item.is_active).length;

  const items =
    options?.isActive === undefined
      ? allGuardians
      : allGuardians.filter((item) => item.is_active === options.isActive);

  return {
    student_id: studentId,
    items,
    active_count: activeCount,
    total_count: totalCount,
  };
}

export async function getGuardianById(
  supabase: SupabaseClient,
  role: UserRole,
  guardianId: string
): Promise<Guardian> {
  assertReadableRole(role);

  const { data, error } = await supabase
    .from('guardians')
    .select(GUARDIAN_COLUMNS)
    .eq('id', guardianId)
    .maybeSingle();

  if (error) {
    throw mapGuardianDbError(error);
  }
  if (!data) {
    throw new GuardianServiceError(
      'NOT_FOUND',
      'Không tìm thấy người giám hộ'
    );
  }

  return normalizeGuardianRow(data);
}

export async function createGuardian(
  supabase: SupabaseClient,
  studentId: string,
  input: CreateGuardianInput
): Promise<Guardian> {
  await assertStudentExists(supabase, studentId);

  const { data, error } = await supabase
    .from('guardians')
    .insert({
      student_id: studentId,
      full_name: input.fullName,
      relationship: input.relationship,
      phone: input.phone,
      email: input.email,
      is_active: input.isActive,
    })
    .select(GUARDIAN_COLUMNS)
    .single();

  if (error) {
    throw mapGuardianDbError(error);
  }

  return normalizeGuardianRow(data);
}

async function assertCanDeactivateGuardian(
  supabase: SupabaseClient,
  existing: Guardian,
  referenceDate: Date
): Promise<void> {
  const { data: studentRow, error: studentError } = await supabase
    .from('students')
    .select('id, date_of_birth')
    .eq('id', existing.student_id)
    .maybeSingle();

  if (studentError) {
    throw mapGuardianDbError(studentError);
  }

  const dob = (studentRow as { date_of_birth?: unknown } | null)
    ?.date_of_birth;
  if (typeof dob !== 'string') {
    return;
  }

  const age = calculateAgeInVietnam(dob, referenceDate);
  if (!Number.isFinite(age) || age >= 18) {
    return;
  }

  const [enrollmentsRes, otherActiveRes] = await Promise.all([
    supabase
      .from('enrollments')
      .select('id')
      .eq('student_id', existing.student_id)
      .limit(1),
    supabase
      .from('guardians')
      .select('id')
      .eq('student_id', existing.student_id)
      .neq('id', existing.id)
      .eq('is_active', true)
      .limit(1),
  ]);

  if (enrollmentsRes.error) {
    throw mapGuardianDbError(enrollmentsRes.error);
  }
  if (otherActiveRes.error) {
    throw mapGuardianDbError(otherActiveRes.error);
  }

  const hasEnrollments = (enrollmentsRes.data?.length ?? 0) > 0;
  const hasOtherActiveGuardian = (otherActiveRes.data?.length ?? 0) > 0;
  if (hasEnrollments && !hasOtherActiveGuardian) {
    throw new GuardianServiceError(
      'LAST_GUARDIAN_REQUIRED',
      undefined,
      'is_active'
    );
  }
}

export async function updateGuardian(
  supabase: SupabaseClient,
  guardianId: string,
  input: UpdateGuardianInput,
  referenceDate: Date = new Date()
): Promise<Guardian> {
  const { data: existingRow, error: fetchError } = await supabase
    .from('guardians')
    .select(GUARDIAN_COLUMNS)
    .eq('id', guardianId)
    .maybeSingle();

  if (fetchError) {
    throw mapGuardianDbError(fetchError);
  }
  if (!existingRow) {
    throw new GuardianServiceError(
      'NOT_FOUND',
      'Không tìm thấy người giám hộ'
    );
  }

  const existing = normalizeGuardianRow(existingRow);

  if (existing.is_active === true && input.isActive === false) {
    await assertCanDeactivateGuardian(supabase, existing, referenceDate);
  }

  const patch: Record<string, unknown> = {};
  if (input.fullName !== undefined) {
    patch.full_name = input.fullName;
  }
  if (input.relationship !== undefined) {
    patch.relationship = input.relationship;
  }
  if (input.phone !== undefined) {
    patch.phone = input.phone;
  }
  if (input.email !== undefined) {
    patch.email = input.email;
  }
  if (input.isActive !== undefined) {
    patch.is_active = input.isActive;
  }

  const { data, error } = await supabase
    .from('guardians')
    .update(patch)
    .eq('id', guardianId)
    .select(GUARDIAN_COLUMNS)
    .maybeSingle();

  if (error) {
    throw mapGuardianDbError(error);
  }
  if (!data) {
    throw new GuardianServiceError('FORBIDDEN');
  }

  return normalizeGuardianRow(data);
}
