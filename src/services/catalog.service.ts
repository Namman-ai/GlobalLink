import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidUuid } from '@/lib/api/validators';
import type { ErrorCode, PaginatedResult } from '@/types/api';
import type { Course, Program } from '@/types/database';

export interface ProgramListItem extends Program {
  course_count: number;
  active_course_count: number;
}

export interface CourseListItem extends Course {
  program_name: string;
  program_is_active: boolean;
}

export interface ProgramDetail extends ProgramListItem {
  courses: CourseListItem[];
}

export interface CourseDetail extends CourseListItem {
  class_count: number;
  enrollment_count: number | null;
  has_enrollments: boolean | null;
}

export interface CreateProgramInput {
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface UpdateProgramInput {
  name?: string;
  description?: string | null;
  isActive?: boolean;
}

export interface ListProgramsParams {
  page: number;
  pageSize: number;
  search?: string;
  isActive?: boolean;
}

export interface CreateCourseInput {
  programId: string;
  code: string;
  name: string;
  description: string | null;
  level: string;
  durationWeeks: number;
  listPrice: number;
  isActive: boolean;
}

export interface UpdateCourseInput {
  programId?: string;
  code?: string;
  name?: string;
  description?: string | null;
  level?: string;
  durationWeeks?: number;
  listPrice?: number;
  isActive?: boolean;
}

export interface ListCoursesParams {
  page: number;
  pageSize: number;
  search?: string;
  programId?: string;
  isActive?: boolean;
}

export type CatalogValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export class CatalogServiceError extends Error {
  readonly code: ErrorCode;
  readonly field?: string;
  readonly overrideMessage?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'CatalogServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

const COURSE_CODE_REGEX = /^[A-Z0-9._-]+$/;
const MAX_NAME_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_CODE_LENGTH = 50;
const MAX_LEVEL_LENGTH = 100;
const MAX_DURATION_WEEKS = 520;
const MAX_LIST_PRICE = 999_999_999_999;

const PROGRAM_COLUMNS =
  'id, name, description, is_active, created_at, updated_at';
const COURSE_WITH_PROGRAM_COLUMNS =
  'id, program_id, code, name, description, level, duration_weeks, list_price, is_active, created_at, updated_at, programs(name, is_active)';

/**
 * Loại bỏ các ký tự điều khiển bộ lọc PostgREST để dùng an toàn trong `.or(...)`.
 */
export function sanitizePostgrestSearch(raw: string): string {
  return raw
    .replace(/[,()*\\_%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseActiveFilter(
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

function failValidation<T>(
  message: string,
  field?: string,
  code: ErrorCode = 'VALIDATION_ERROR'
): CatalogValidationResult<T> {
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
  label: string,
  maxLength: number,
  field: string
): CatalogValidationResult<string> {
  if (typeof value !== 'string') {
    return failValidation(`${label} không hợp lệ`, field);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return failValidation(`Vui lòng nhập ${label.toLowerCase()}`, field);
  }
  if (trimmed.length > maxLength) {
    return failValidation(
      `${label} không được vượt quá ${maxLength} ký tự`,
      field
    );
  }
  return { ok: true, data: trimmed };
}

function validateOptionalDescription(
  value: unknown
): CatalogValidationResult<string | null> {
  if (value === undefined || value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== 'string') {
    return failValidation('Mô tả không hợp lệ', 'description');
  }
  const trimmed = value.trim();
  if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
    return failValidation(
      `Mô tả không được vượt quá ${MAX_DESCRIPTION_LENGTH} ký tự`,
      'description'
    );
  }
  return { ok: true, data: trimmed.length > 0 ? trimmed : null };
}

function validateCourseCode(value: unknown): CatalogValidationResult<string> {
  if (typeof value !== 'string') {
    return failValidation('Mã khóa học không hợp lệ', 'code');
  }
  const normalized = value.trim().toUpperCase();
  if (normalized.length === 0) {
    return failValidation('Vui lòng nhập mã khóa học', 'code');
  }
  if (normalized.length > MAX_CODE_LENGTH) {
    return failValidation(
      `Mã khóa học không được vượt quá ${MAX_CODE_LENGTH} ký tự`,
      'code'
    );
  }
  if (!COURSE_CODE_REGEX.test(normalized)) {
    return failValidation(
      'Mã khóa học chỉ gồm chữ cái không dấu, số và ký tự . _ -',
      'code'
    );
  }
  return { ok: true, data: normalized };
}

function validateDurationWeeks(
  value: unknown
): CatalogValidationResult<number> {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > MAX_DURATION_WEEKS
  ) {
    return failValidation(
      `Thời lượng phải là số nguyên từ 1 đến ${MAX_DURATION_WEEKS} tuần`,
      'duration_weeks'
    );
  }
  return { ok: true, data: value };
}

function validateListPrice(value: unknown): CatalogValidationResult<number> {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return failValidation('Học phí niêm yết phải là số nguyên', 'list_price');
  }
  if (value < 0) {
    return failValidation('Học phí không được âm', 'list_price');
  }
  if (!Number.isInteger(value) || value > MAX_LIST_PRICE) {
    return failValidation(
      'Học phí niêm yết không hợp lệ (tối đa 999.999.999.999 đ)',
      'list_price'
    );
  }
  return { ok: true, data: value };
}

function validateBooleanFlag(
  value: unknown,
  field: string
): CatalogValidationResult<boolean> {
  if (typeof value !== 'boolean') {
    return failValidation('Trạng thái hoạt động không hợp lệ', field);
  }
  return { ok: true, data: value };
}

export function validateCreateProgramPayload(
  body: unknown
): CatalogValidationResult<CreateProgramInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu chương trình phải là đối tượng JSON hợp lệ'
    );
  }

  const nameRes = validateRequiredText(
    record.name,
    'Tên chương trình',
    MAX_NAME_LENGTH,
    'name'
  );
  if (!nameRes.ok) {
    return nameRes;
  }

  const descRes = validateOptionalDescription(record.description);
  if (!descRes.ok) {
    return descRes;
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
      name: nameRes.data,
      description: descRes.data,
      isActive,
    },
  };
}

export function validateUpdateProgramPayload(
  body: unknown
): CatalogValidationResult<UpdateProgramInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu cập nhật chương trình phải là đối tượng JSON hợp lệ'
    );
  }

  const patch: UpdateProgramInput = {};
  let hasField = false;

  if (record.name !== undefined) {
    hasField = true;
    const nameRes = validateRequiredText(
      record.name,
      'Tên chương trình',
      MAX_NAME_LENGTH,
      'name'
    );
    if (!nameRes.ok) {
      return nameRes;
    }
    patch.name = nameRes.data;
  }

  if (record.description !== undefined) {
    hasField = true;
    const descRes = validateOptionalDescription(record.description);
    if (!descRes.ok) {
      return descRes;
    }
    patch.description = descRes.data;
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

export function validateCreateCoursePayload(
  body: unknown
): CatalogValidationResult<CreateCourseInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation('Dữ liệu khóa học phải là đối tượng JSON hợp lệ');
  }

  const rawProgramId = pickField(record, 'program_id', 'programId');
  if (!isValidUuid(rawProgramId)) {
    return failValidation(
      'Vui lòng chọn chương trình đào tạo',
      'program_id'
    );
  }

  const codeRes = validateCourseCode(record.code);
  if (!codeRes.ok) {
    return codeRes;
  }

  const nameRes = validateRequiredText(
    record.name,
    'Tên khóa học',
    MAX_NAME_LENGTH,
    'name'
  );
  if (!nameRes.ok) {
    return nameRes;
  }

  const descRes = validateOptionalDescription(record.description);
  if (!descRes.ok) {
    return descRes;
  }

  const levelRes = validateRequiredText(
    record.level,
    'Trình độ',
    MAX_LEVEL_LENGTH,
    'level'
  );
  if (!levelRes.ok) {
    return levelRes;
  }

  const durationRes = validateDurationWeeks(
    pickField(record, 'duration_weeks', 'durationWeeks')
  );
  if (!durationRes.ok) {
    return durationRes;
  }

  const priceRes = validateListPrice(
    pickField(record, 'list_price', 'listPrice')
  );
  if (!priceRes.ok) {
    return priceRes;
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
      programId: rawProgramId.trim(),
      code: codeRes.data,
      name: nameRes.data,
      description: descRes.data,
      level: levelRes.data,
      durationWeeks: durationRes.data,
      listPrice: priceRes.data,
      isActive,
    },
  };
}

export function validateUpdateCoursePayload(
  body: unknown
): CatalogValidationResult<UpdateCourseInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu cập nhật khóa học phải là đối tượng JSON hợp lệ'
    );
  }

  const patch: UpdateCourseInput = {};
  let hasField = false;

  const rawProgramId = pickField(record, 'program_id', 'programId');
  if (rawProgramId !== undefined) {
    hasField = true;
    if (!isValidUuid(rawProgramId)) {
      return failValidation(
        'Vui lòng chọn chương trình đào tạo',
        'program_id'
      );
    }
    patch.programId = rawProgramId.trim();
  }

  if (record.code !== undefined) {
    hasField = true;
    const codeRes = validateCourseCode(record.code);
    if (!codeRes.ok) {
      return codeRes;
    }
    patch.code = codeRes.data;
  }

  if (record.name !== undefined) {
    hasField = true;
    const nameRes = validateRequiredText(
      record.name,
      'Tên khóa học',
      MAX_NAME_LENGTH,
      'name'
    );
    if (!nameRes.ok) {
      return nameRes;
    }
    patch.name = nameRes.data;
  }

  if (record.description !== undefined) {
    hasField = true;
    const descRes = validateOptionalDescription(record.description);
    if (!descRes.ok) {
      return descRes;
    }
    patch.description = descRes.data;
  }

  if (record.level !== undefined) {
    hasField = true;
    const levelRes = validateRequiredText(
      record.level,
      'Trình độ',
      MAX_LEVEL_LENGTH,
      'level'
    );
    if (!levelRes.ok) {
      return levelRes;
    }
    patch.level = levelRes.data;
  }

  const rawDuration = pickField(record, 'duration_weeks', 'durationWeeks');
  if (rawDuration !== undefined) {
    hasField = true;
    const durationRes = validateDurationWeeks(rawDuration);
    if (!durationRes.ok) {
      return durationRes;
    }
    patch.durationWeeks = durationRes.data;
  }

  const rawPrice = pickField(record, 'list_price', 'listPrice');
  if (rawPrice !== undefined) {
    hasField = true;
    const priceRes = validateListPrice(rawPrice);
    if (!priceRes.ok) {
      return priceRes;
    }
    patch.listPrice = priceRes.data;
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

export function mapCatalogDbError(error: {
  message?: string | null;
  code?: string | null;
  details?: string | null;
}): CatalogServiceError {
  const message = (error.message ?? '').trim();
  const details = (error.details ?? '').trim();

  switch (error.code) {
    case '23505':
      if (
        message.includes('courses_code_key') ||
        message.includes('(code)') ||
        details.includes('(code)')
      ) {
        return new CatalogServiceError(
          'CONFLICT',
          'Mã khóa học đã tồn tại, vui lòng chọn mã khác',
          'code'
        );
      }
      return new CatalogServiceError('CONFLICT', 'Dữ liệu đã tồn tại');
    case '23503':
      return new CatalogServiceError(
        'NOT_FOUND',
        'Không tìm thấy chương trình đào tạo được chọn',
        'program_id'
      );
    case '42501':
      return new CatalogServiceError('FORBIDDEN');
    case '22P02':
      return new CatalogServiceError('VALIDATION_ERROR');
    case '23514':
      if (message.includes('list_price')) {
        return new CatalogServiceError(
          'VALIDATION_ERROR',
          'Học phí không được âm',
          'list_price'
        );
      }
      if (message.includes('duration_weeks')) {
        return new CatalogServiceError(
          'VALIDATION_ERROR',
          'Thời lượng phải lớn hơn 0',
          'duration_weeks'
        );
      }
      return new CatalogServiceError('VALIDATION_ERROR');
    case 'PGRST116':
      return new CatalogServiceError('NOT_FOUND');
    default:
      return new CatalogServiceError('INTERNAL_ERROR');
  }
}

export function normalizeProgramRow(row: unknown): Program {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new CatalogServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    typeof record.name !== 'string' ||
    typeof record.is_active !== 'boolean' ||
    typeof record.created_at !== 'string' ||
    typeof record.updated_at !== 'string'
  ) {
    throw new CatalogServiceError('INTERNAL_ERROR');
  }

  return {
    id: record.id,
    name: record.name,
    description:
      typeof record.description === 'string' ? record.description : null,
    is_active: record.is_active,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

export function normalizeCourseRow(
  row: unknown,
  fallbackProgram?: { name: string; is_active: boolean }
): CourseListItem {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new CatalogServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  const durationWeeks = Number(record.duration_weeks);
  const listPrice = Number(record.list_price);

  if (
    typeof record.id !== 'string' ||
    typeof record.program_id !== 'string' ||
    typeof record.code !== 'string' ||
    typeof record.name !== 'string' ||
    typeof record.level !== 'string' ||
    typeof record.is_active !== 'boolean' ||
    typeof record.created_at !== 'string' ||
    typeof record.updated_at !== 'string' ||
    !Number.isFinite(durationWeeks) ||
    !Number.isFinite(listPrice)
  ) {
    throw new CatalogServiceError('INTERNAL_ERROR');
  }

  const rawProgram = Array.isArray(record.programs)
    ? record.programs[0]
    : record.programs;
  const programRel =
    rawProgram && typeof rawProgram === 'object'
      ? (rawProgram as Record<string, unknown>)
      : null;

  const programName =
    programRel && typeof programRel.name === 'string'
      ? programRel.name
      : (fallbackProgram?.name ?? '');
  const programIsActive =
    programRel && typeof programRel.is_active === 'boolean'
      ? programRel.is_active
      : (fallbackProgram?.is_active ?? true);

  return {
    id: record.id,
    program_id: record.program_id,
    code: record.code,
    name: record.name,
    description:
      typeof record.description === 'string' ? record.description : null,
    level: record.level,
    duration_weeks: durationWeeks,
    list_price: listPrice,
    is_active: record.is_active,
    created_at: record.created_at,
    updated_at: record.updated_at,
    program_name: programName,
    program_is_active: programIsActive,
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

async function ensureProgramExists(
  supabase: SupabaseClient,
  programId: string
): Promise<void> {
  const { data, error } = await supabase
    .from('programs')
    .select('id')
    .eq('id', programId)
    .maybeSingle();

  if (error) {
    throw mapCatalogDbError(error);
  }
  if (!data) {
    throw new CatalogServiceError(
      'NOT_FOUND',
      'Không tìm thấy chương trình đào tạo được chọn',
      'program_id'
    );
  }
}

export async function listPrograms(
  supabase: SupabaseClient,
  params: ListProgramsParams
): Promise<PaginatedResult<ProgramListItem>> {
  const page = Math.max(1, Math.floor(params.page));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('programs')
    .select(PROGRAM_COLUMNS, { count: 'exact' });

  if (typeof params.isActive === 'boolean') {
    query = query.eq('is_active', params.isActive);
  }

  const term = params.search ? sanitizePostgrestSearch(params.search) : '';
  if (term) {
    query = query.or(`name.ilike.%${term}%,description.ilike.%${term}%`);
  }

  const { data, count, error } = await query
    .order('is_active', { ascending: false })
    .order('name', { ascending: true })
    .range(from, to);

  if (error) {
    throw mapCatalogDbError(error);
  }

  const programs = (data ?? []).map((row) => normalizeProgramRow(row));
  const countsByProgram = new Map<
    string,
    { total: number; active: number }
  >();

  if (programs.length > 0) {
    const programIds = programs.map((item) => item.id);
    const { data: courseRows, error: coursesError } = await supabase
      .from('courses')
      .select('program_id, is_active')
      .in('program_id', programIds);

    if (coursesError) {
      throw mapCatalogDbError(coursesError);
    }

    for (const row of courseRows ?? []) {
      const rec = row as { program_id?: unknown; is_active?: unknown };
      if (typeof rec.program_id !== 'string') {
        continue;
      }
      const prev = countsByProgram.get(rec.program_id) ?? {
        total: 0,
        active: 0,
      };
      prev.total += 1;
      if (rec.is_active === true) {
        prev.active += 1;
      }
      countsByProgram.set(rec.program_id, prev);
    }
  }

  const items: ProgramListItem[] = programs.map((program) => {
    const counts = countsByProgram.get(program.id) ?? { total: 0, active: 0 };
    return {
      ...program,
      course_count: counts.total,
      active_course_count: counts.active,
    };
  });

  const total = typeof count === 'number' ? count : items.length;
  return {
    items,
    pagination: buildPaginationMeta(page, pageSize, total),
  };
}

export async function getProgramById(
  supabase: SupabaseClient,
  id: string
): Promise<ProgramDetail> {
  const { data: programRow, error: programError } = await supabase
    .from('programs')
    .select(PROGRAM_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (programError) {
    throw mapCatalogDbError(programError);
  }
  if (!programRow) {
    throw new CatalogServiceError(
      'NOT_FOUND',
      'Không tìm thấy chương trình đào tạo'
    );
  }

  const program = normalizeProgramRow(programRow);

  const { data: courseRows, error: coursesError } = await supabase
    .from('courses')
    .select(
      'id, program_id, code, name, description, level, duration_weeks, list_price, is_active, created_at, updated_at'
    )
    .eq('program_id', id)
    .order('is_active', { ascending: false })
    .order('code', { ascending: true });

  if (coursesError) {
    throw mapCatalogDbError(coursesError);
  }

  const courses = (courseRows ?? []).map((row) =>
    normalizeCourseRow(row, {
      name: program.name,
      is_active: program.is_active,
    })
  );

  return {
    ...program,
    course_count: courses.length,
    active_course_count: courses.filter((c) => c.is_active).length,
    courses,
  };
}

export async function createProgram(
  supabase: SupabaseClient,
  input: CreateProgramInput
): Promise<Program> {
  const { data, error } = await supabase
    .from('programs')
    .insert({
      name: input.name,
      description: input.description,
      is_active: input.isActive,
    })
    .select(PROGRAM_COLUMNS)
    .single();

  if (error) {
    throw mapCatalogDbError(error);
  }

  return normalizeProgramRow(data);
}

export async function updateProgram(
  supabase: SupabaseClient,
  id: string,
  input: UpdateProgramInput
): Promise<Program> {
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) {
    patch.name = input.name;
  }
  if (input.description !== undefined) {
    patch.description = input.description;
  }
  if (input.isActive !== undefined) {
    patch.is_active = input.isActive;
  }

  const { data, error } = await supabase
    .from('programs')
    .update(patch)
    .eq('id', id)
    .select(PROGRAM_COLUMNS)
    .maybeSingle();

  if (error) {
    throw mapCatalogDbError(error);
  }
  if (!data) {
    throw new CatalogServiceError(
      'NOT_FOUND',
      'Không tìm thấy chương trình đào tạo'
    );
  }

  return normalizeProgramRow(data);
}

export async function listCourses(
  supabase: SupabaseClient,
  params: ListCoursesParams
): Promise<PaginatedResult<CourseListItem>> {
  const page = Math.max(1, Math.floor(params.page));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('courses')
    .select(COURSE_WITH_PROGRAM_COLUMNS, { count: 'exact' });

  if (params.programId) {
    query = query.eq('program_id', params.programId);
  }
  if (typeof params.isActive === 'boolean') {
    query = query.eq('is_active', params.isActive);
  }

  const term = params.search ? sanitizePostgrestSearch(params.search) : '';
  if (term) {
    query = query.or(
      `name.ilike.%${term}%,code.ilike.%${term}%,level.ilike.%${term}%`
    );
  }

  const { data, count, error } = await query
    .order('is_active', { ascending: false })
    .order('created_at', { ascending: false })
    .order('code', { ascending: true })
    .range(from, to);

  if (error) {
    throw mapCatalogDbError(error);
  }

  const items = (data ?? []).map((row) => normalizeCourseRow(row));
  const total = typeof count === 'number' ? count : items.length;

  return {
    items,
    pagination: buildPaginationMeta(page, pageSize, total),
  };
}

export async function getCourseById(
  supabase: SupabaseClient,
  id: string,
  options?: { includeEnrollmentStats?: boolean }
): Promise<CourseDetail> {
  const { data: courseRow, error: courseError } = await supabase
    .from('courses')
    .select(COURSE_WITH_PROGRAM_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (courseError) {
    throw mapCatalogDbError(courseError);
  }
  if (!courseRow) {
    throw new CatalogServiceError('NOT_FOUND', 'Không tìm thấy khóa học');
  }

  const course = normalizeCourseRow(courseRow);

  const { data: classRows, error: classesError } = await supabase
    .from('classes')
    .select('id')
    .eq('course_id', id);

  if (classesError) {
    throw mapCatalogDbError(classesError);
  }

  const classIds = (classRows ?? [])
    .map((row) => (row as { id?: unknown }).id)
    .filter((classId): classId is string => typeof classId === 'string');

  let enrollmentCount: number | null = null;
  let hasEnrollments: boolean | null = null;

  if (options?.includeEnrollmentStats === true) {
    if (classIds.length === 0) {
      enrollmentCount = 0;
      hasEnrollments = false;
    } else {
      const { count, error: enrollmentsError } = await supabase
        .from('enrollments')
        .select('id', { count: 'exact', head: true })
        .in('class_id', classIds);

      if (enrollmentsError) {
        throw mapCatalogDbError(enrollmentsError);
      }

      enrollmentCount = typeof count === 'number' ? count : 0;
      hasEnrollments = enrollmentCount > 0;
    }
  }

  return {
    ...course,
    class_count: classIds.length,
    enrollment_count: enrollmentCount,
    has_enrollments: hasEnrollments,
  };
}

export async function createCourse(
  supabase: SupabaseClient,
  input: CreateCourseInput
): Promise<CourseListItem> {
  await ensureProgramExists(supabase, input.programId);

  const { data, error } = await supabase
    .from('courses')
    .insert({
      program_id: input.programId,
      code: input.code,
      name: input.name,
      description: input.description,
      level: input.level,
      duration_weeks: input.durationWeeks,
      list_price: input.listPrice,
      is_active: input.isActive,
    })
    .select(COURSE_WITH_PROGRAM_COLUMNS)
    .single();

  if (error) {
    throw mapCatalogDbError(error);
  }

  return normalizeCourseRow(data);
}

export async function updateCourse(
  supabase: SupabaseClient,
  id: string,
  input: UpdateCourseInput
): Promise<CourseListItem> {
  if (input.programId !== undefined) {
    await ensureProgramExists(supabase, input.programId);
  }

  const patch: Record<string, unknown> = {};
  if (input.programId !== undefined) {
    patch.program_id = input.programId;
  }
  if (input.code !== undefined) {
    patch.code = input.code;
  }
  if (input.name !== undefined) {
    patch.name = input.name;
  }
  if (input.description !== undefined) {
    patch.description = input.description;
  }
  if (input.level !== undefined) {
    patch.level = input.level;
  }
  if (input.durationWeeks !== undefined) {
    patch.duration_weeks = input.durationWeeks;
  }
  if (input.listPrice !== undefined) {
    patch.list_price = input.listPrice;
  }
  if (input.isActive !== undefined) {
    patch.is_active = input.isActive;
  }

  const { data, error } = await supabase
    .from('courses')
    .update(patch)
    .eq('id', id)
    .select(COURSE_WITH_PROGRAM_COLUMNS)
    .maybeSingle();

  if (error) {
    throw mapCatalogDbError(error);
  }
  if (!data) {
    throw new CatalogServiceError('NOT_FOUND', 'Không tìm thấy khóa học');
  }

  return normalizeCourseRow(data);
}
