import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidUuid } from '@/lib/api/validators';
import { sanitizePostgrestSearch } from '@/services/catalog.service';
import { isValidIsoCalendarDate } from '@/services/students.service';
import type { ErrorCode, PaginatedResult } from '@/types/api';
import type { ClassSeat, ClassStatus } from '@/types/database';

export { sanitizePostgrestSearch };

export const ALL_CLASS_STATUSES = [
  'preparing',
  'enrolling',
  'in_progress',
  'completed',
  'cancelled',
] as const satisfies readonly ClassStatus[];

export const ALLOWED_CLASS_STATUS_TRANSITIONS: Record<
  ClassStatus,
  readonly ClassStatus[]
> = {
  preparing: ['enrolling', 'cancelled'],
  enrolling: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
};

export const CLASS_STATUS_LABELS: Record<ClassStatus, string> = {
  preparing: 'Chuẩn bị',
  enrolling: 'Đang tuyển sinh',
  in_progress: 'Đang học',
  completed: 'Đã kết thúc',
  cancelled: 'Đã hủy',
};

export interface ClassListItem {
  id: string;
  code: string;
  course_id: string;
  course_code: string;
  course_name: string;
  course_list_price: number;
  course_is_active: boolean;
  program_name: string;
  teacher_id: string | null;
  teacher_name: string | null;
  teacher_is_active: boolean | null;
  start_date: string;
  max_students: number;
  schedule_text: string | null;
  status: ClassStatus;
  enrolled_count: number;
  remaining_seats: number;
  is_full: boolean;
  allowed_next_statuses: ClassStatus[];
}

export interface ClassEnrollmentSummary {
  id: string;
  student_id: string;
  student_code: string;
  student_name: string;
  applied_fee: number;
  discount_percent: number;
  amount_due: number;
  created_at: string;
}

export interface ClassDetail extends ClassListItem {
  course_level: string;
  course_duration_weeks: number;
  teacher_phone: string | null;
  teacher_email: string | null;
  teacher_expertise: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  enrollments: ClassEnrollmentSummary[] | null;
}

export interface CreateClassInput {
  code: string;
  courseId: string;
  teacherId: string | null;
  startDate: string;
  maxStudents: number;
  scheduleText: string | null;
}

export interface UpdateClassInput {
  code?: string;
  courseId?: string;
  teacherId?: string | null;
  startDate?: string;
  maxStudents?: number;
  scheduleText?: string | null;
  status?: ClassStatus;
}

export interface TransitionClassStatusInput {
  status: ClassStatus;
  teacherId?: string | null;
}

export interface ListClassesParams {
  page: number;
  pageSize: number;
  search?: string;
  courseId?: string;
  teacherId?: string;
  status?: ClassStatus;
}

export type ClassValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export class ClassServiceError extends Error {
  readonly code: ErrorCode;
  readonly field?: string;
  readonly overrideMessage?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'ClassServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

const CLASS_CODE_REGEX = /^[A-Z0-9._-]+$/;
const MAX_CODE_LENGTH = 50;
const MAX_SCHEDULE_LENGTH = 500;
const MIN_START_YEAR = 2000;
const MAX_START_YEAR = 2100;
const MAX_CLASS_CAPACITY = 500;

const CLASS_SEATS_COLUMNS =
  'class_id, code, course_id, teacher_id, start_date, max_students, schedule_text, status, enrolled_count, remaining_seats';

const CLASS_META_COLUMNS = 'id, created_by, created_at, updated_at';

const COURSE_SUMMARY_COLUMNS =
  'id, code, name, level, duration_weeks, list_price, is_active, programs(name)';

const TEACHER_SUMMARY_COLUMNS =
  'id, full_name, phone, email, expertise, is_active';

const CLASS_ENROLLMENT_COLUMNS =
  'id, student_id, applied_fee, discount_percent, amount_due, created_at, students(student_code, full_name)';

interface CourseSummaryRecord {
  id: string;
  code: string;
  name: string;
  level: string;
  duration_weeks: number;
  list_price: number;
  is_active: boolean;
  program_name: string;
}

interface TeacherSummaryRecord {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  expertise: string | null;
  is_active: boolean;
}

function failValidation<T>(
  message: string,
  field?: string,
  code: ErrorCode = 'VALIDATION_ERROR'
): ClassValidationResult<T> {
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

export function isClassStatus(value: unknown): value is ClassStatus {
  return (
    typeof value === 'string' &&
    (ALL_CLASS_STATUSES as readonly string[]).includes(value)
  );
}

export function parseClassStatusFilter(
  raw: string | null
): { ok: true; value: ClassStatus | undefined } | { ok: false } {
  if (raw === null) {
    return { ok: true, value: undefined };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === '' || normalized === 'all') {
    return { ok: true, value: undefined };
  }
  if (isClassStatus(normalized)) {
    return { ok: true, value: normalized };
  }
  return { ok: false };
}

export function getAllowedNextClassStatuses(
  currentStatus: ClassStatus
): ClassStatus[] {
  return [...ALLOWED_CLASS_STATUS_TRANSITIONS[currentStatus]];
}

export function canTransitionClassStatus(
  from: ClassStatus,
  to: ClassStatus
): boolean {
  return ALLOWED_CLASS_STATUS_TRANSITIONS[from].includes(to);
}

export function validateClassStatusTransition(params: {
  currentStatus: ClassStatus;
  targetStatus: ClassStatus;
  teacherId: string | null;
  enrolledCount: number;
}): ClassValidationResult<ClassStatus> {
  const { currentStatus, targetStatus, teacherId, enrolledCount } = params;

  if (!canTransitionClassStatus(currentStatus, targetStatus)) {
    const allowed = getAllowedNextClassStatuses(currentStatus);
    if (allowed.length === 0) {
      return failValidation(
        `Lớp ở trạng thái "${CLASS_STATUS_LABELS[currentStatus]}" không thể chuyển sang trạng thái khác`,
        'status',
        'INVALID_STATUS_TRANSITION'
      );
    }
    const allowedLabels = allowed
      .map((status) => CLASS_STATUS_LABELS[status])
      .join(', ');
    return failValidation(
      `Không thể chuyển lớp từ "${CLASS_STATUS_LABELS[currentStatus]}" sang "${CLASS_STATUS_LABELS[targetStatus]}". Các trạng thái được phép: ${allowedLabels}`,
      'status',
      'INVALID_STATUS_TRANSITION'
    );
  }

  if (
    (targetStatus === 'enrolling' ||
      targetStatus === 'in_progress' ||
      targetStatus === 'completed') &&
    !teacherId
  ) {
    return failValidation(
      'Cần gán giáo viên trước khi mở tuyển sinh',
      'teacher_id',
      'TEACHER_REQUIRED'
    );
  }

  if (
    currentStatus === 'enrolling' &&
    targetStatus === 'cancelled' &&
    enrolledCount > 0
  ) {
    return failValidation(
      'Không thể hủy lớp đang tuyển sinh đã có học viên đăng ký',
      'status',
      'CLASS_HAS_ENROLLMENTS'
    );
  }

  return { ok: true, data: targetStatus };
}

function validateClassCode(value: unknown): ClassValidationResult<string> {
  if (typeof value !== 'string') {
    return failValidation('Mã lớp học không hợp lệ', 'code');
  }
  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    return failValidation('Vui lòng nhập mã lớp học', 'code');
  }
  if (normalized.length > MAX_CODE_LENGTH) {
    return failValidation(
      `Mã lớp học không được vượt quá ${MAX_CODE_LENGTH} ký tự`,
      'code'
    );
  }
  if (!CLASS_CODE_REGEX.test(normalized)) {
    return failValidation(
      'Mã lớp chỉ gồm chữ cái không dấu, số và ký tự . _ -',
      'code'
    );
  }
  return { ok: true, data: normalized };
}

function validateCourseId(value: unknown): ClassValidationResult<string> {
  if (!isValidUuid(value)) {
    return failValidation('Vui lòng chọn khóa học hợp lệ', 'course_id');
  }
  return { ok: true, data: value.trim() };
}

function validateOptionalTeacherId(
  value: unknown
): ClassValidationResult<string | null> {
  if (value === undefined || value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== 'string') {
    return failValidation('Giáo viên phụ trách không hợp lệ', 'teacher_id');
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { ok: true, data: null };
  }
  if (!isValidUuid(trimmed)) {
    return failValidation('Mã giáo viên không hợp lệ', 'teacher_id');
  }
  return { ok: true, data: trimmed };
}

function validateStartDate(value: unknown): ClassValidationResult<string> {
  if (typeof value !== 'string') {
    return failValidation(
      'Vui lòng chọn ngày khai giảng hợp lệ (YYYY-MM-DD)',
      'start_date'
    );
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return failValidation('Vui lòng chọn ngày khai giảng', 'start_date');
  }
  if (!isValidIsoCalendarDate(trimmed)) {
    return failValidation(
      'Ngày khai giảng không tồn tại hoặc sai định dạng YYYY-MM-DD',
      'start_date'
    );
  }
  const year = Number(trimmed.slice(0, 4));
  if (year < MIN_START_YEAR || year > MAX_START_YEAR) {
    return failValidation(
      `Năm khai giảng phải nằm trong khoảng ${MIN_START_YEAR}–${MAX_START_YEAR}`,
      'start_date'
    );
  }
  return { ok: true, data: trimmed };
}

function validateMaxStudents(value: unknown): ClassValidationResult<number> {
  let parsed: number | null = null;
  if (typeof value === 'number') {
    parsed = value;
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^-?\d+$/.test(trimmed)) {
      parsed = Number(trimmed);
    }
  }

  if (parsed === null || !Number.isSafeInteger(parsed)) {
    return failValidation('Sĩ số tối đa phải là số nguyên', 'max_students');
  }
  if (parsed < 1 || parsed > MAX_CLASS_CAPACITY) {
    return failValidation(
      `Sĩ số tối đa phải từ 1 đến ${MAX_CLASS_CAPACITY} học viên`,
      'max_students'
    );
  }
  return { ok: true, data: parsed };
}

function validateOptionalScheduleText(
  value: unknown
): ClassValidationResult<string | null> {
  if (value === undefined || value === null) {
    return { ok: true, data: null };
  }
  if (typeof value !== 'string') {
    return failValidation('Mô tả lịch học không hợp lệ', 'schedule_text');
  }
  const trimmed = value.trim();
  if (trimmed.length > MAX_SCHEDULE_LENGTH) {
    return failValidation(
      `Lịch học không được vượt quá ${MAX_SCHEDULE_LENGTH} ký tự`,
      'schedule_text'
    );
  }
  return { ok: true, data: trimmed.length > 0 ? trimmed : null };
}

export function validateCreateClassPayload(
  body: unknown
): ClassValidationResult<CreateClassInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation('Dữ liệu tạo lớp học phải là đối tượng JSON hợp lệ');
  }

  const codeRes = validateClassCode(record.code);
  if (!codeRes.ok) {
    return codeRes;
  }

  const rawCourseId = pickField(record, 'course_id', 'courseId');
  const courseRes = validateCourseId(rawCourseId);
  if (!courseRes.ok) {
    return courseRes;
  }

  const rawTeacherId = pickField(record, 'teacher_id', 'teacherId');
  const teacherRes = validateOptionalTeacherId(rawTeacherId);
  if (!teacherRes.ok) {
    return teacherRes;
  }

  const rawStartDate = pickField(record, 'start_date', 'startDate');
  const startDateRes = validateStartDate(rawStartDate);
  if (!startDateRes.ok) {
    return startDateRes;
  }

  const rawMaxStudents = pickField(record, 'max_students', 'maxStudents');
  const maxStudentsRes = validateMaxStudents(rawMaxStudents);
  if (!maxStudentsRes.ok) {
    return maxStudentsRes;
  }

  const rawScheduleText = pickField(record, 'schedule_text', 'scheduleText');
  const scheduleRes = validateOptionalScheduleText(rawScheduleText);
  if (!scheduleRes.ok) {
    return scheduleRes;
  }

  if (record.status !== undefined && record.status !== 'preparing') {
    return failValidation(
      'Lớp mới tạo phải ở trạng thái Chuẩn bị',
      'status'
    );
  }

  return {
    ok: true,
    data: {
      code: codeRes.data,
      courseId: courseRes.data,
      teacherId: teacherRes.data,
      startDate: startDateRes.data,
      maxStudents: maxStudentsRes.data,
      scheduleText: scheduleRes.data,
    },
  };
}

export function validateUpdateClassPayload(
  body: unknown
): ClassValidationResult<UpdateClassInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu cập nhật lớp học phải là đối tượng JSON hợp lệ'
    );
  }

  const patch: UpdateClassInput = {};
  let hasField = false;

  if (record.code !== undefined) {
    hasField = true;
    const codeRes = validateClassCode(record.code);
    if (!codeRes.ok) {
      return codeRes;
    }
    patch.code = codeRes.data;
  }

  const rawCourseId = pickField(record, 'course_id', 'courseId');
  if (rawCourseId !== undefined) {
    hasField = true;
    const courseRes = validateCourseId(rawCourseId);
    if (!courseRes.ok) {
      return courseRes;
    }
    patch.courseId = courseRes.data;
  }

  const rawTeacherId = pickField(record, 'teacher_id', 'teacherId');
  if (rawTeacherId !== undefined) {
    hasField = true;
    const teacherRes = validateOptionalTeacherId(rawTeacherId);
    if (!teacherRes.ok) {
      return teacherRes;
    }
    patch.teacherId = teacherRes.data;
  }

  const rawStartDate = pickField(record, 'start_date', 'startDate');
  if (rawStartDate !== undefined) {
    hasField = true;
    const startDateRes = validateStartDate(rawStartDate);
    if (!startDateRes.ok) {
      return startDateRes;
    }
    patch.startDate = startDateRes.data;
  }

  const rawMaxStudents = pickField(record, 'max_students', 'maxStudents');
  if (rawMaxStudents !== undefined) {
    hasField = true;
    const maxStudentsRes = validateMaxStudents(rawMaxStudents);
    if (!maxStudentsRes.ok) {
      return maxStudentsRes;
    }
    patch.maxStudents = maxStudentsRes.data;
  }

  const rawScheduleText = pickField(record, 'schedule_text', 'scheduleText');
  if (rawScheduleText !== undefined) {
    hasField = true;
    const scheduleRes = validateOptionalScheduleText(rawScheduleText);
    if (!scheduleRes.ok) {
      return scheduleRes;
    }
    patch.scheduleText = scheduleRes.data;
  }

  if (record.status !== undefined) {
    hasField = true;
    if (!isClassStatus(record.status)) {
      return failValidation('Trạng thái lớp học không hợp lệ', 'status');
    }
    patch.status = record.status;
  }

  if (!hasField) {
    return failValidation('Cần cung cấp ít nhất một trường để cập nhật');
  }

  return { ok: true, data: patch };
}

export function validateTransitionClassStatusPayload(
  body: unknown
): ClassValidationResult<TransitionClassStatusInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation(
      'Dữ liệu chuyển trạng thái lớp phải là đối tượng JSON hợp lệ'
    );
  }

  const rawStatus =
    record.status !== undefined
      ? record.status
      : pickField(record, 'target_status', 'targetStatus');

  if (!isClassStatus(rawStatus)) {
    return failValidation('Trạng thái lớp mục tiêu không hợp lệ', 'status');
  }

  const rawTeacherId = pickField(record, 'teacher_id', 'teacherId');
  const result: TransitionClassStatusInput = {
    status: rawStatus,
  };

  if (rawTeacherId !== undefined) {
    const teacherRes = validateOptionalTeacherId(rawTeacherId);
    if (!teacherRes.ok) {
      return teacherRes;
    }
    result.teacherId = teacherRes.data;
  }

  return { ok: true, data: result };
}

export function mapClassDbError(error: {
  message?: string | null;
  code?: string | null;
  details?: string | null;
}): ClassServiceError {
  const message = error.message ?? '';

  if (error.code === 'P0001') {
    if (message.includes('TEACHER_REQUIRED')) {
      return new ClassServiceError('TEACHER_REQUIRED', undefined, 'teacher_id');
    }
    if (message.includes('INVALID_STATUS_TRANSITION')) {
      return new ClassServiceError(
        'INVALID_STATUS_TRANSITION',
        undefined,
        'status'
      );
    }
    if (message.includes('CLASS_HAS_ENROLLMENTS')) {
      return new ClassServiceError(
        'CLASS_HAS_ENROLLMENTS',
        undefined,
        'status'
      );
    }
    if (message.includes('MAX_STUDENTS_BELOW_ENROLLED')) {
      return new ClassServiceError(
        'MAX_STUDENTS_BELOW_ENROLLED',
        undefined,
        'max_students'
      );
    }
    return new ClassServiceError('VALIDATION_ERROR');
  }

  switch (error.code) {
    case '42501':
      return new ClassServiceError('FORBIDDEN');
    case '23505':
      return new ClassServiceError('CONFLICT', 'Mã lớp học đã tồn tại', 'code');
    case '23503':
      if (message.includes('course_id') || (error.details ?? '').includes('course_id')) {
        return new ClassServiceError(
          'NOT_FOUND',
          'Không tìm thấy khóa học được chọn',
          'course_id'
        );
      }
      if (message.includes('teacher_id') || (error.details ?? '').includes('teacher_id')) {
        return new ClassServiceError(
          'NOT_FOUND',
          'Không tìm thấy giáo viên được chọn',
          'teacher_id'
        );
      }
      return new ClassServiceError('VALIDATION_ERROR');
    case '23514':
      if (message.includes('classes_teacher_required_when_active')) {
        return new ClassServiceError(
          'TEACHER_REQUIRED',
          undefined,
          'teacher_id'
        );
      }
      return new ClassServiceError('VALIDATION_ERROR');
    case '22P02':
    case '22007':
    case '22008':
      return new ClassServiceError('VALIDATION_ERROR');
    case 'PGRST116':
      return new ClassServiceError('NOT_FOUND', 'Không tìm thấy lớp học');
    default:
      return new ClassServiceError('INTERNAL_ERROR');
  }
}

export function normalizeClassSeatRow(row: unknown): ClassSeat {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new ClassServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  const maxStudents = Number(record.max_students);
  const enrolledCount = Number(record.enrolled_count);
  const remainingSeats = Number(record.remaining_seats);

  if (
    typeof record.class_id !== 'string' ||
    typeof record.code !== 'string' ||
    typeof record.course_id !== 'string' ||
    typeof record.start_date !== 'string' ||
    !isClassStatus(record.status) ||
    !Number.isFinite(maxStudents) ||
    !Number.isFinite(enrolledCount) ||
    !Number.isFinite(remainingSeats)
  ) {
    throw new ClassServiceError('INTERNAL_ERROR');
  }

  return {
    class_id: record.class_id,
    code: record.code,
    course_id: record.course_id,
    teacher_id: typeof record.teacher_id === 'string' ? record.teacher_id : null,
    start_date: record.start_date,
    max_students: maxStudents,
    schedule_text:
      typeof record.schedule_text === 'string' ? record.schedule_text : null,
    status: record.status,
    enrolled_count: enrolledCount,
    remaining_seats: remainingSeats,
  };
}

export function normalizeClassEnrollmentRow(
  row: unknown
): ClassEnrollmentSummary {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new ClassServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  const appliedFee = Number(record.applied_fee);
  const discountPercent = Number(record.discount_percent);
  const amountDue = Number(record.amount_due);

  if (
    typeof record.id !== 'string' ||
    typeof record.student_id !== 'string' ||
    typeof record.created_at !== 'string' ||
    !Number.isFinite(appliedFee) ||
    !Number.isFinite(discountPercent) ||
    !Number.isFinite(amountDue)
  ) {
    throw new ClassServiceError('INTERNAL_ERROR');
  }

  const rawStudent = Array.isArray(record.students)
    ? record.students[0]
    : record.students;
  const studentRel =
    rawStudent && typeof rawStudent === 'object'
      ? (rawStudent as Record<string, unknown>)
      : null;

  return {
    id: record.id,
    student_id: record.student_id,
    student_code:
      studentRel && typeof studentRel.student_code === 'string'
        ? studentRel.student_code
        : '',
    student_name:
      studentRel && typeof studentRel.full_name === 'string'
        ? studentRel.full_name
        : '',
    applied_fee: appliedFee,
    discount_percent: discountPercent,
    amount_due: amountDue,
    created_at: record.created_at,
  };
}

function normalizeCourseSummary(row: unknown): CourseSummaryRecord {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new ClassServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  const durationWeeks = Number(record.duration_weeks);
  const listPrice = Number(record.list_price);

  if (
    typeof record.id !== 'string' ||
    typeof record.code !== 'string' ||
    typeof record.name !== 'string' ||
    typeof record.level !== 'string' ||
    typeof record.is_active !== 'boolean' ||
    !Number.isFinite(durationWeeks) ||
    !Number.isFinite(listPrice)
  ) {
    throw new ClassServiceError('INTERNAL_ERROR');
  }

  const rawProgram = Array.isArray(record.programs)
    ? record.programs[0]
    : record.programs;
  const programRel =
    rawProgram && typeof rawProgram === 'object'
      ? (rawProgram as Record<string, unknown>)
      : null;

  return {
    id: record.id,
    code: record.code,
    name: record.name,
    level: record.level,
    duration_weeks: durationWeeks,
    list_price: listPrice,
    is_active: record.is_active,
    program_name:
      programRel && typeof programRel.name === 'string' ? programRel.name : '',
  };
}

function normalizeTeacherSummary(row: unknown): TeacherSummaryRecord {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new ClassServiceError('INTERNAL_ERROR');
  }
  const record = row as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    typeof record.full_name !== 'string' ||
    typeof record.is_active !== 'boolean'
  ) {
    throw new ClassServiceError('INTERNAL_ERROR');
  }

  return {
    id: record.id,
    full_name: record.full_name,
    phone: typeof record.phone === 'string' ? record.phone : null,
    email: typeof record.email === 'string' ? record.email : null,
    expertise: typeof record.expertise === 'string' ? record.expertise : null,
    is_active: record.is_active,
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

function buildClassListItem(
  seat: ClassSeat,
  course: CourseSummaryRecord | undefined,
  teacher: TeacherSummaryRecord | undefined
): ClassListItem {
  return {
    id: seat.class_id,
    code: seat.code,
    course_id: seat.course_id,
    course_code: course?.code ?? '',
    course_name: course?.name ?? '',
    course_list_price: course?.list_price ?? 0,
    course_is_active: course?.is_active ?? true,
    program_name: course?.program_name ?? '',
    teacher_id: seat.teacher_id,
    teacher_name: teacher?.full_name ?? null,
    teacher_is_active: teacher ? teacher.is_active : null,
    start_date: seat.start_date,
    max_students: seat.max_students,
    schedule_text: seat.schedule_text,
    status: seat.status,
    enrolled_count: seat.enrolled_count,
    remaining_seats: seat.remaining_seats,
    is_full: seat.remaining_seats <= 0,
    allowed_next_statuses: getAllowedNextClassStatuses(seat.status),
  };
}

async function ensureActiveCourse(
  supabase: SupabaseClient,
  courseId: string
): Promise<CourseSummaryRecord> {
  const { data, error } = await supabase
    .from('courses')
    .select(COURSE_SUMMARY_COLUMNS)
    .eq('id', courseId)
    .maybeSingle();

  if (error) {
    throw mapClassDbError(error);
  }
  if (!data) {
    throw new ClassServiceError(
      'NOT_FOUND',
      'Không tìm thấy khóa học được chọn',
      'course_id'
    );
  }

  const course = normalizeCourseSummary(data);
  if (!course.is_active) {
    throw new ClassServiceError(
      'VALIDATION_ERROR',
      'Khóa học đã ngừng hoạt động, không thể mở lớp mới',
      'course_id'
    );
  }
  return course;
}

async function ensureActiveTeacher(
  supabase: SupabaseClient,
  teacherId: string
): Promise<TeacherSummaryRecord> {
  const { data, error } = await supabase
    .from('teachers')
    .select(TEACHER_SUMMARY_COLUMNS)
    .eq('id', teacherId)
    .maybeSingle();

  if (error) {
    throw mapClassDbError(error);
  }
  if (!data) {
    throw new ClassServiceError(
      'NOT_FOUND',
      'Không tìm thấy giáo viên được chọn',
      'teacher_id'
    );
  }

  const teacher = normalizeTeacherSummary(data);
  if (!teacher.is_active) {
    throw new ClassServiceError(
      'VALIDATION_ERROR',
      'Giáo viên đã nghỉ, vui lòng chọn giáo viên đang làm việc',
      'teacher_id'
    );
  }
  return teacher;
}

export async function listClasses(
  supabase: SupabaseClient,
  params: ListClassesParams
): Promise<PaginatedResult<ClassListItem>> {
  const page = Math.max(1, Math.floor(params.page));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const term = params.search ? sanitizePostgrestSearch(params.search) : '';
  let matchedCourseIds: string[] = [];

  if (term) {
    const { data: matchedCourses, error: courseSearchError } = await supabase
      .from('courses')
      .select('id')
      .or(`code.ilike.%${term}%,name.ilike.%${term}%`);

    if (courseSearchError) {
      throw mapClassDbError(courseSearchError);
    }

    matchedCourseIds = (matchedCourses ?? [])
      .map((row) => (row as { id?: unknown }).id)
      .filter((id): id is string => typeof id === 'string');
  }

  let query = supabase
    .from('class_seats')
    .select(CLASS_SEATS_COLUMNS, { count: 'exact' });

  if (params.courseId) {
    query = query.eq('course_id', params.courseId);
  }
  if (params.status) {
    query = query.eq('status', params.status);
  }
  if (params.teacherId) {
    if (params.teacherId === 'unassigned') {
      query = query.is('teacher_id', null);
    } else {
      query = query.eq('teacher_id', params.teacherId);
    }
  }

  if (term) {
    const orParts = [
      `code.ilike.%${term}%`,
      `schedule_text.ilike.%${term}%`,
    ];
    if (matchedCourseIds.length > 0) {
      orParts.push(`course_id.in.(${matchedCourseIds.join(',')})`);
    }
    query = query.or(orParts.join(','));
  }

  const { data, count, error } = await query
    .order('start_date', { ascending: false })
    .order('code', { ascending: true })
    .range(from, to);

  if (error) {
    throw mapClassDbError(error);
  }

  const seats = (data ?? []).map((row) => normalizeClassSeatRow(row));
  const courseMap = new Map<string, CourseSummaryRecord>();
  const teacherMap = new Map<string, TeacherSummaryRecord>();

  if (seats.length > 0) {
    const courseIds = Array.from(new Set(seats.map((item) => item.course_id)));
    const teacherIds = Array.from(
      new Set(
        seats
          .map((item) => item.teacher_id)
          .filter((id): id is string => typeof id === 'string')
      )
    );

    const { data: courseRows, error: coursesError } = await supabase
      .from('courses')
      .select(COURSE_SUMMARY_COLUMNS)
      .in('id', courseIds);

    if (coursesError) {
      throw mapClassDbError(coursesError);
    }

    for (const row of courseRows ?? []) {
      const normalized = normalizeCourseSummary(row);
      courseMap.set(normalized.id, normalized);
    }

    if (teacherIds.length > 0) {
      const { data: teacherRows, error: teachersError } = await supabase
        .from('teachers')
        .select(TEACHER_SUMMARY_COLUMNS)
        .in('id', teacherIds);

      if (teachersError) {
        throw mapClassDbError(teachersError);
      }

      for (const row of teacherRows ?? []) {
        const normalized = normalizeTeacherSummary(row);
        teacherMap.set(normalized.id, normalized);
      }
    }
  }

  const items = seats.map((seat) =>
    buildClassListItem(
      seat,
      courseMap.get(seat.course_id),
      seat.teacher_id ? teacherMap.get(seat.teacher_id) : undefined
    )
  );

  const total = typeof count === 'number' ? count : items.length;
  return {
    items,
    pagination: buildPaginationMeta(page, pageSize, total),
  };
}

export async function getClassById(
  supabase: SupabaseClient,
  id: string,
  options?: { includeEnrollments?: boolean }
): Promise<ClassDetail> {
  const { data: seatRow, error: seatError } = await supabase
    .from('class_seats')
    .select(CLASS_SEATS_COLUMNS)
    .eq('class_id', id)
    .maybeSingle();

  if (seatError) {
    throw mapClassDbError(seatError);
  }
  if (!seatRow) {
    throw new ClassServiceError('NOT_FOUND', 'Không tìm thấy lớp học');
  }

  const seat = normalizeClassSeatRow(seatRow);

  const { data: metaRow, error: metaError } = await supabase
    .from('classes')
    .select(CLASS_META_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (metaError) {
    throw mapClassDbError(metaError);
  }
  if (!metaRow) {
    throw new ClassServiceError('NOT_FOUND', 'Không tìm thấy lớp học');
  }

  const meta = metaRow as {
    id?: unknown;
    created_by?: unknown;
    created_at?: unknown;
    updated_at?: unknown;
  };
  if (
    typeof meta.created_at !== 'string' ||
    typeof meta.updated_at !== 'string'
  ) {
    throw new ClassServiceError('INTERNAL_ERROR');
  }

  const { data: courseRow, error: courseError } = await supabase
    .from('courses')
    .select(COURSE_SUMMARY_COLUMNS)
    .eq('id', seat.course_id)
    .maybeSingle();

  if (courseError) {
    throw mapClassDbError(courseError);
  }
  const course = courseRow ? normalizeCourseSummary(courseRow) : undefined;

  let teacher: TeacherSummaryRecord | undefined;
  if (seat.teacher_id) {
    const { data: teacherRow, error: teacherError } = await supabase
      .from('teachers')
      .select(TEACHER_SUMMARY_COLUMNS)
      .eq('id', seat.teacher_id)
      .maybeSingle();

    if (teacherError) {
      throw mapClassDbError(teacherError);
    }
    if (teacherRow) {
      teacher = normalizeTeacherSummary(teacherRow);
    }
  }

  let enrollments: ClassEnrollmentSummary[] | null = null;
  if (options?.includeEnrollments === true) {
    const { data: enrollmentRows, error: enrollmentsError } = await supabase
      .from('enrollments')
      .select(CLASS_ENROLLMENT_COLUMNS)
      .eq('class_id', id)
      .order('created_at', { ascending: false });

    if (enrollmentsError) {
      throw mapClassDbError(enrollmentsError);
    }

    enrollments = (enrollmentRows ?? []).map((row) =>
      normalizeClassEnrollmentRow(row)
    );
  }

  const listItem = buildClassListItem(seat, course, teacher);

  return {
    ...listItem,
    course_level: course?.level ?? '',
    course_duration_weeks: course?.duration_weeks ?? 0,
    teacher_phone: teacher?.phone ?? null,
    teacher_email: teacher?.email ?? null,
    teacher_expertise: teacher?.expertise ?? null,
    created_by: typeof meta.created_by === 'string' ? meta.created_by : null,
    created_at: meta.created_at,
    updated_at: meta.updated_at,
    enrollments,
  };
}

export async function createClass(
  supabase: SupabaseClient,
  input: CreateClassInput,
  createdBy: string
): Promise<ClassDetail> {
  await ensureActiveCourse(supabase, input.courseId);

  if (input.teacherId !== null) {
    await ensureActiveTeacher(supabase, input.teacherId);
  }

  const { data, error } = await supabase
    .from('classes')
    .insert({
      code: input.code,
      course_id: input.courseId,
      teacher_id: input.teacherId,
      start_date: input.startDate,
      max_students: input.maxStudents,
      schedule_text: input.scheduleText,
      status: 'preparing',
      created_by: createdBy,
    })
    .select('id')
    .single();

  if (error) {
    throw mapClassDbError(error);
  }

  const insertedId = (data as { id?: unknown } | null)?.id;
  if (typeof insertedId !== 'string') {
    throw new ClassServiceError('INTERNAL_ERROR');
  }

  return getClassById(supabase, insertedId, { includeEnrollments: true });
}

export async function updateClass(
  supabase: SupabaseClient,
  id: string,
  input: UpdateClassInput
): Promise<ClassDetail> {
  const { data: existingSeatRow, error: existingError } = await supabase
    .from('class_seats')
    .select(CLASS_SEATS_COLUMNS)
    .eq('class_id', id)
    .maybeSingle();

  if (existingError) {
    throw mapClassDbError(existingError);
  }
  if (!existingSeatRow) {
    throw new ClassServiceError('NOT_FOUND', 'Không tìm thấy lớp học');
  }

  const existing = normalizeClassSeatRow(existingSeatRow);

  if (input.courseId !== undefined && input.courseId !== existing.course_id) {
    if (existing.status !== 'preparing' || existing.enrolled_count > 0) {
      throw new ClassServiceError(
        'CONFLICT',
        'Chỉ có thể đổi khóa học khi lớp ở trạng thái Chuẩn bị và chưa có học viên đăng ký',
        'course_id'
      );
    }
    await ensureActiveCourse(supabase, input.courseId);
  }

  if (
    input.teacherId !== undefined &&
    input.teacherId !== existing.teacher_id &&
    input.teacherId !== null
  ) {
    await ensureActiveTeacher(supabase, input.teacherId);
  }

  const effectiveTeacherId =
    input.teacherId !== undefined ? input.teacherId : existing.teacher_id;
  const effectiveStatus = input.status ?? existing.status;

  if (input.status !== undefined && input.status !== existing.status) {
    const transitionCheck = validateClassStatusTransition({
      currentStatus: existing.status,
      targetStatus: input.status,
      teacherId: effectiveTeacherId,
      enrolledCount: existing.enrolled_count,
    });
    if (!transitionCheck.ok) {
      throw new ClassServiceError(
        transitionCheck.code,
        transitionCheck.message,
        transitionCheck.field
      );
    }
  }

  if (
    (effectiveStatus === 'enrolling' ||
      effectiveStatus === 'in_progress' ||
      effectiveStatus === 'completed') &&
    !effectiveTeacherId
  ) {
    throw new ClassServiceError(
      'TEACHER_REQUIRED',
      'Lớp đang tuyển sinh hoặc đang học bắt buộc phải có giáo viên phụ trách',
      'teacher_id'
    );
  }

  if (
    input.maxStudents !== undefined &&
    input.maxStudents < existing.enrolled_count
  ) {
    throw new ClassServiceError(
      'MAX_STUDENTS_BELOW_ENROLLED',
      'Sĩ số tối đa không thể nhỏ hơn số học viên đã đăng ký',
      'max_students'
    );
  }

  const patch: Record<string, unknown> = {};
  if (input.code !== undefined) {
    patch.code = input.code;
  }
  if (input.courseId !== undefined) {
    patch.course_id = input.courseId;
  }
  if (input.teacherId !== undefined) {
    patch.teacher_id = input.teacherId;
  }
  if (input.startDate !== undefined) {
    patch.start_date = input.startDate;
  }
  if (input.maxStudents !== undefined) {
    patch.max_students = input.maxStudents;
  }
  if (input.scheduleText !== undefined) {
    patch.schedule_text = input.scheduleText;
  }
  if (input.status !== undefined) {
    patch.status = input.status;
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from('classes')
    .update(patch)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (updateError) {
    throw mapClassDbError(updateError);
  }
  if (!updatedRow) {
    throw new ClassServiceError('NOT_FOUND', 'Không tìm thấy lớp học');
  }

  return getClassById(supabase, id, { includeEnrollments: true });
}

export async function transitionClassStatus(
  supabase: SupabaseClient,
  id: string,
  input: TransitionClassStatusInput
): Promise<ClassDetail> {
  const { data: existingSeatRow, error: existingError } = await supabase
    .from('class_seats')
    .select(CLASS_SEATS_COLUMNS)
    .eq('class_id', id)
    .maybeSingle();

  if (existingError) {
    throw mapClassDbError(existingError);
  }
  if (!existingSeatRow) {
    throw new ClassServiceError('NOT_FOUND', 'Không tìm thấy lớp học');
  }

  const existing = normalizeClassSeatRow(existingSeatRow);

  if (
    input.teacherId !== undefined &&
    input.teacherId !== existing.teacher_id &&
    input.teacherId !== null
  ) {
    await ensureActiveTeacher(supabase, input.teacherId);
  }

  const effectiveTeacherId =
    input.teacherId !== undefined ? input.teacherId : existing.teacher_id;

  const transitionCheck = validateClassStatusTransition({
    currentStatus: existing.status,
    targetStatus: input.status,
    teacherId: effectiveTeacherId,
    enrolledCount: existing.enrolled_count,
  });

  if (!transitionCheck.ok) {
    throw new ClassServiceError(
      transitionCheck.code,
      transitionCheck.message,
      transitionCheck.field
    );
  }

  const patch: Record<string, unknown> = {
    status: input.status,
  };
  if (input.teacherId !== undefined) {
    patch.teacher_id = input.teacherId;
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from('classes')
    .update(patch)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (updateError) {
    throw mapClassDbError(updateError);
  }
  if (!updatedRow) {
    throw new ClassServiceError('NOT_FOUND', 'Không tìm thấy lớp học');
  }

  return getClassById(supabase, id, { includeEnrollments: true });
}
