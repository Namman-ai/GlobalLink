import type { SupabaseClient } from '@supabase/supabase-js';
import { calculateAgeInVietnam, isValidUuid } from '@/lib/api/validators';
import { sanitizePostgrestSearch } from '@/services/catalog.service';
import type { ErrorCode, PaginatedResult } from '@/types/api';
import type { ClassStatus, Enrollment, UserRole } from '@/types/database';

export interface CreateEnrollmentInput {
  studentId: string;
  classId: string;
  discountPercent: number;
}

export interface ListEnrollmentsParams {
  page: number;
  pageSize: number;
  studentId?: string;
  classId?: string;
}

export interface ListEnrollmentsWithDetailsParams extends ListEnrollmentsParams {
  search?: string;
  referenceDate?: Date;
}

export interface EnrollmentGuardianSummary {
  id: string;
  full_name: string;
  relationship: string;
  phone: string;
}

export interface EnrollmentListItem extends Enrollment {
  student_code: string;
  student_name: string;
  student_phone: string | null;
  student_date_of_birth: string | null;
  student_age: number | null;
  class_code: string;
  course_id: string | null;
  course_code: string | null;
  course_name: string;
  start_date: string | null;
  schedule_text: string | null;
  class_status: ClassStatus | null;
  enrolled_count: number | null;
  max_students: number | null;
  remaining_seats: number | null;
  discount_amount: number;
  total_paid: number | null;
  balance: number | null;
}

export interface EnrollmentDetail extends EnrollmentListItem {
  program_name: string | null;
  active_guardians: EnrollmentGuardianSummary[] | null;
}

export type ValidateCreateEnrollmentResult =
  | { ok: true; data: CreateEnrollmentInput }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export const ALLOWED_ENROLLMENT_READ_ROLES: readonly UserRole[] = [
  'advisor',
  'academic',
  'cashier',
];

export class EnrollmentServiceError extends Error {
  readonly code: ErrorCode;
  readonly field?: string;
  readonly overrideMessage?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'EnrollmentServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

/**
 * Chuẩn hóa và kiểm tra mức giảm học phí trong khoảng 0–50% (BR10).
 */
export function normalizeDiscountPercent(discountPercent: number): number {
  if (
    typeof discountPercent !== 'number' ||
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 50
  ) {
    throw new EnrollmentServiceError(
      'INVALID_DISCOUNT',
      undefined,
      'discount_percent'
    );
  }

  return Math.round(discountPercent * 100) / 100;
}

/**
 * Tính số phải thu theo công thức mục 2.5.2 (SRS), làm tròn đến đồng:
 * `Số phải thu = Học phí áp dụng × (1 − Mức giảm / 100)`.
 * Dùng số nguyên theo basis point (1/100%) để khớp `ROUND(numeric, 0)` của PostgreSQL.
 */
export function calculateAmountDue(
  appliedFee: number,
  discountPercent = 0
): number {
  if (
    typeof appliedFee !== 'number' ||
    !Number.isFinite(appliedFee) ||
    appliedFee < 0
  ) {
    throw new EnrollmentServiceError(
      'VALIDATION_ERROR',
      'Học phí áp dụng không hợp lệ',
      'applied_fee'
    );
  }

  const normalizedDiscount = normalizeDiscountPercent(discountPercent);
  const discountBps = Math.round(normalizedDiscount * 100);
  const scaledFee = Math.round(appliedFee);
  const netNumerator = scaledFee * (10000 - discountBps);
  return Math.floor((netNumerator + 5000) / 10000);
}

/**
 * Kiểm tra dữ liệu đầu vào của `POST /api/enrollments`.
 */
export function validateCreateEnrollmentPayload(
  body: unknown
): ValidateCreateEnrollmentResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Dữ liệu đăng ký phải là đối tượng JSON hợp lệ',
    };
  }

  const record = body as Record<string, unknown>;
  const rawStudentId =
    record.student_id !== undefined ? record.student_id : record.studentId;
  const rawClassId =
    record.class_id !== undefined ? record.class_id : record.classId;
  const rawDiscount =
    record.discount_percent !== undefined
      ? record.discount_percent
      : record.discountPercent;

  if (!isValidUuid(rawStudentId)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Mã học viên không hợp lệ',
      field: 'student_id',
    };
  }

  if (!isValidUuid(rawClassId)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Mã lớp học không hợp lệ',
      field: 'class_id',
    };
  }

  const discountInput =
    rawDiscount === undefined || rawDiscount === null ? 0 : rawDiscount;

  if (
    typeof discountInput !== 'number' ||
    !Number.isFinite(discountInput) ||
    discountInput < 0 ||
    discountInput > 50
  ) {
    return {
      ok: false,
      code: 'INVALID_DISCOUNT',
      field: 'discount_percent',
    };
  }

  return {
    ok: true,
    data: {
      studentId: rawStudentId.trim(),
      classId: rawClassId.trim(),
      discountPercent: Math.round(discountInput * 100) / 100,
    },
  };
}

/**
 * Chuyển lỗi kỹ thuật từ hàm RPC `create_enrollment` / PostgreSQL sang lỗi nghiệp vụ rõ ràng.
 */
export function mapEnrollmentRpcError(error: {
  message?: string | null;
  code?: string | null;
  details?: string | null;
}): EnrollmentServiceError {
  const message = (error.message ?? '').trim();
  const details = (error.details ?? '').trim();

  switch (message) {
    case 'UNAUTHORIZED':
      return new EnrollmentServiceError('UNAUTHORIZED');
    case 'FORBIDDEN':
      return new EnrollmentServiceError(
        'FORBIDDEN',
        'Chỉ nhân viên tư vấn đang hoạt động mới được đăng ký lớp'
      );
    case 'VALIDATION_ERROR':
      return new EnrollmentServiceError('VALIDATION_ERROR');
    case 'INVALID_DISCOUNT':
      return new EnrollmentServiceError(
        'INVALID_DISCOUNT',
        undefined,
        'discount_percent'
      );
    case 'NOT_FOUND': {
      if (details.includes('CLASS_NOT_FOUND')) {
        return new EnrollmentServiceError(
          'NOT_FOUND',
          'Không tìm thấy lớp học',
          'class_id'
        );
      }
      if (details.includes('STUDENT_NOT_FOUND')) {
        return new EnrollmentServiceError(
          'NOT_FOUND',
          'Không tìm thấy học viên',
          'student_id'
        );
      }
      if (details.includes('COURSE_NOT_FOUND')) {
        return new EnrollmentServiceError(
          'NOT_FOUND',
          'Không tìm thấy khóa học của lớp',
          'class_id'
        );
      }
      return new EnrollmentServiceError('NOT_FOUND');
    }
    case 'CLASS_NOT_ENROLLING':
      return new EnrollmentServiceError(
        'CLASS_NOT_ENROLLING',
        undefined,
        'class_id'
      );
    case 'DUPLICATE_ENROLLMENT':
      return new EnrollmentServiceError('DUPLICATE_ENROLLMENT');
    case 'CLASS_FULL':
      return new EnrollmentServiceError('CLASS_FULL', undefined, 'class_id');
    case 'GUARDIAN_REQUIRED':
      return new EnrollmentServiceError(
        'GUARDIAN_REQUIRED',
        undefined,
        'student_id'
      );
    default:
      break;
  }

  switch (error.code) {
    case '23505':
      return new EnrollmentServiceError('DUPLICATE_ENROLLMENT');
    case '42501':
      return new EnrollmentServiceError('FORBIDDEN');
    case '22P02':
      return new EnrollmentServiceError('VALIDATION_ERROR');
    case '23514':
      if (message.includes('discount_percent')) {
        return new EnrollmentServiceError(
          'INVALID_DISCOUNT',
          undefined,
          'discount_percent'
        );
      }
      return new EnrollmentServiceError('VALIDATION_ERROR');
    default:
      return new EnrollmentServiceError('INTERNAL_ERROR');
  }
}

function normalizeEnrollmentRow(row: unknown): Enrollment {
  const candidate = Array.isArray(row) ? row[0] : row;
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    throw new EnrollmentServiceError('INTERNAL_ERROR');
  }

  const record = candidate as Record<string, unknown>;
  const appliedFee = Number(record.applied_fee);
  const discountPercent = Number(record.discount_percent);
  const amountDue = Number(record.amount_due);

  if (
    typeof record.id !== 'string' ||
    typeof record.student_id !== 'string' ||
    typeof record.class_id !== 'string' ||
    typeof record.created_by !== 'string' ||
    typeof record.created_at !== 'string' ||
    !Number.isFinite(appliedFee) ||
    !Number.isFinite(discountPercent) ||
    !Number.isFinite(amountDue)
  ) {
    throw new EnrollmentServiceError('INTERNAL_ERROR');
  }

  return {
    id: record.id,
    student_id: record.student_id,
    class_id: record.class_id,
    applied_fee: appliedFee,
    discount_percent: discountPercent,
    amount_due: amountDue,
    created_by: record.created_by,
    created_at: record.created_at,
  };
}

/**
 * Kiểm tra quyền Tư vấn, mức giảm 0–50%, điều kiện người giám hộ (BR08) rồi gọi RPC `create_enrollment`.
 * Cơ sở dữ liệu giữ quyền quyết định cuối cùng và khóa dòng lớp để chống tranh chấp chỗ cuối (BR06, BR13).
 */
export async function createEnrollmentWithChecks(
  supabase: SupabaseClient,
  input: CreateEnrollmentInput,
  referenceDate: Date = new Date()
): Promise<Enrollment> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new EnrollmentServiceError('UNAUTHORIZED');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    throw new EnrollmentServiceError('INTERNAL_ERROR');
  }

  if (!profile || profile.is_active !== true || profile.role !== 'advisor') {
    throw new EnrollmentServiceError(
      'FORBIDDEN',
      'Chỉ nhân viên tư vấn đang hoạt động mới được đăng ký lớp'
    );
  }

  const normalizedDiscount = normalizeDiscountPercent(input.discountPercent);

  const { data: student, error: studentError } = await supabase
    .from('students')
    .select('id, date_of_birth')
    .eq('id', input.studentId)
    .maybeSingle();

  if (studentError) {
    throw new EnrollmentServiceError('INTERNAL_ERROR');
  }

  if (!student) {
    throw new EnrollmentServiceError(
      'NOT_FOUND',
      'Không tìm thấy học viên',
      'student_id'
    );
  }

  const age = calculateAgeInVietnam(
    String(student.date_of_birth),
    referenceDate
  );

  if (!Number.isFinite(age)) {
    throw new EnrollmentServiceError(
      'VALIDATION_ERROR',
      'Ngày sinh học viên không hợp lệ',
      'student_id'
    );
  }

  if (age < 18) {
    const { data: guardian, error: guardianError } = await supabase
      .from('guardians')
      .select('id')
      .eq('student_id', input.studentId)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    if (guardianError) {
      throw new EnrollmentServiceError('INTERNAL_ERROR');
    }

    if (!guardian) {
      throw new EnrollmentServiceError(
        'GUARDIAN_REQUIRED',
        undefined,
        'student_id'
      );
    }
  }

  const { data: rpcData, error: rpcError } = await supabase.rpc(
    'create_enrollment',
    {
      p_student_id: input.studentId,
      p_class_id: input.classId,
      p_discount_percent: normalizedDiscount,
    }
  );

  if (rpcError) {
    throw mapEnrollmentRpcError(rpcError);
  }

  return normalizeEnrollmentRow(rpcData);
}

async function authorizeEnrollmentReader(
  supabase: SupabaseClient
): Promise<{ userId: string; role: UserRole }> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new EnrollmentServiceError('UNAUTHORIZED');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    throw new EnrollmentServiceError('INTERNAL_ERROR');
  }

  if (
    !profile ||
    profile.is_active !== true ||
    !ALLOWED_ENROLLMENT_READ_ROLES.includes(profile.role as UserRole)
  ) {
    throw new EnrollmentServiceError('FORBIDDEN');
  }

  return { userId: user.id, role: profile.role as UserRole };
}

function emptyPaginatedResult<T>(
  page: number,
  pageSize: number
): PaginatedResult<T> {
  return {
    items: [],
    pagination: {
      page,
      pageSize,
      total: 0,
      totalPages: 0,
    },
  };
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeEnrollmentBalanceRow(raw: Record<string, unknown>) {
  return {
    enrollment_id: String(raw.enrollment_id),
    student_id: String(raw.student_id),
    student_code: String(raw.student_code ?? ''),
    student_name: String(raw.student_name ?? ''),
    class_id: String(raw.class_id),
    class_code: String(raw.class_code ?? ''),
    course_name: String(raw.course_name ?? ''),
    applied_fee: toFiniteNumber(raw.applied_fee),
    discount_percent: toFiniteNumber(raw.discount_percent),
    amount_due: toFiniteNumber(raw.amount_due),
    total_paid: toFiniteNumber(raw.total_paid),
    balance: toFiniteNumber(raw.balance),
    created_at: String(raw.created_at ?? ''),
  };
}

/**
 * Lấy danh sách đăng ký lớp có phân trang và lọc theo học viên / lớp học.
 * Chỉ cấp quyền đọc cho Tư vấn, Học vụ và Thu ngân đang hoạt động.
 */
export async function listEnrollments(
  supabase: SupabaseClient,
  params: ListEnrollmentsParams
): Promise<PaginatedResult<Enrollment>> {
  await authorizeEnrollmentReader(supabase);

  const page = Math.max(1, Math.floor(params.page));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('enrollments')
    .select(
      'id, student_id, class_id, applied_fee, discount_percent, amount_due, created_by, created_at',
      { count: 'exact' }
    );

  if (params.studentId) {
    query = query.eq('student_id', params.studentId);
  }
  if (params.classId) {
    query = query.eq('class_id', params.classId);
  }

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    throw new EnrollmentServiceError('INTERNAL_ERROR');
  }

  const items = (data ?? []).map((row) => normalizeEnrollmentRow(row));
  const total = typeof count === 'number' ? count : items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);

  return {
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
    },
  };
}

/**
 * Lấy danh sách đăng ký lớp kèm thông tin học viên, lớp học và công nợ theo đúng phạm vi vai trò:
 * - Thu ngân: chỉ đọc `enrollment_balances` + `cashier_students` (4 cột) + `enrollments.created_by`.
 * - Học vụ: đọc `enrollments`, `students`, `class_seats`, `courses` (không đọc `enrollment_balances`).
 * - Tư vấn: đọc đầy đủ bao gồm công nợ từ `enrollment_balances`.
 */
export async function listEnrollmentsWithDetails(
  supabase: SupabaseClient,
  params: ListEnrollmentsWithDetailsParams
): Promise<PaginatedResult<EnrollmentListItem>> {
  const { role } = await authorizeEnrollmentReader(supabase);

  const page = Math.max(1, Math.floor(params.page));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const referenceDate = params.referenceDate ?? new Date();

  const rawSearch = (params.search ?? '').trim();
  const searchTerm = rawSearch ? sanitizePostgrestSearch(rawSearch) : '';
  const searchUuid = isValidUuid(rawSearch) ? rawSearch : null;

  if (role === 'cashier') {
    let balanceQuery = supabase
      .from('enrollment_balances')
      .select(
        'enrollment_id, student_id, student_code, student_name, class_id, class_code, course_name, applied_fee, discount_percent, amount_due, total_paid, balance, created_at',
        { count: 'exact' }
      );

    if (params.studentId) {
      balanceQuery = balanceQuery.eq('student_id', params.studentId);
    }
    if (params.classId) {
      balanceQuery = balanceQuery.eq('class_id', params.classId);
    }

    if (searchTerm || searchUuid) {
      const orParts: string[] = [];
      if (searchTerm) {
        orParts.push(
          `student_code.ilike.%${searchTerm}%`,
          `student_name.ilike.%${searchTerm}%`,
          `class_code.ilike.%${searchTerm}%`,
          `course_name.ilike.%${searchTerm}%`
        );
      }
      if (searchUuid) {
        orParts.push(`enrollment_id.eq.${searchUuid}`);
      }
      balanceQuery = balanceQuery.or(orParts.join(','));
    }

    const { data, count, error } = await balanceQuery
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw new EnrollmentServiceError('INTERNAL_ERROR');
    }

    const rows = (data ?? []).map((row) =>
      normalizeEnrollmentBalanceRow(row as Record<string, unknown>)
    );

    if (rows.length === 0) {
      const total = typeof count === 'number' ? count : 0;
      return {
        items: [],
        pagination: {
          page,
          pageSize,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
        },
      };
    }

    const studentIds = Array.from(new Set(rows.map((r) => r.student_id)));
    const enrollmentIds = Array.from(new Set(rows.map((r) => r.enrollment_id)));

    const [cashierStudentsRes, enrollmentMetaRes] = await Promise.all([
      supabase
        .from('cashier_students')
        .select('id, phone')
        .in('id', studentIds),
      supabase
        .from('enrollments')
        .select('id, created_by')
        .in('id', enrollmentIds),
    ]);

    if (cashierStudentsRes.error || enrollmentMetaRes.error) {
      throw new EnrollmentServiceError('INTERNAL_ERROR');
    }

    const phoneByStudentId = new Map<string, string | null>();
    for (const s of (cashierStudentsRes.data ?? []) as Array<
      Record<string, unknown>
    >) {
      phoneByStudentId.set(
        String(s.id),
        typeof s.phone === 'string' ? s.phone : null
      );
    }

    const createdByEnrollmentId = new Map<string, string>();
    for (const e of (enrollmentMetaRes.data ?? []) as Array<
      Record<string, unknown>
    >) {
      createdByEnrollmentId.set(String(e.id), String(e.created_by ?? ''));
    }

    const items: EnrollmentListItem[] = rows.map((row) => ({
      id: row.enrollment_id,
      student_id: row.student_id,
      class_id: row.class_id,
      applied_fee: row.applied_fee,
      discount_percent: row.discount_percent,
      amount_due: row.amount_due,
      created_by: createdByEnrollmentId.get(row.enrollment_id) ?? '',
      created_at: row.created_at,
      student_code: row.student_code,
      student_name: row.student_name,
      student_phone: phoneByStudentId.get(row.student_id) ?? null,
      student_date_of_birth: null,
      student_age: null,
      class_code: row.class_code,
      course_id: null,
      course_code: null,
      course_name: row.course_name,
      start_date: null,
      schedule_text: null,
      class_status: null,
      enrolled_count: null,
      max_students: null,
      remaining_seats: null,
      discount_amount: Math.max(0, row.applied_fee - row.amount_due),
      total_paid: row.total_paid,
      balance: row.balance,
    }));

    const total = typeof count === 'number' ? count : items.length;
    return {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      },
    };
  }

  // Nhánh advisor & academic
  let orFilterClause: string | null = null;

  if (searchTerm || searchUuid) {
    const [studentsMatchRes, classesMatchRes, coursesMatchRes] =
      searchTerm
        ? await Promise.all([
            supabase
              .from('students')
              .select('id')
              .or(
                `student_code.ilike.%${searchTerm}%,full_name.ilike.%${searchTerm}%,phone.ilike.%${searchTerm}%`
              )
              .limit(200),
            supabase
              .from('classes')
              .select('id')
              .ilike('code', `%${searchTerm}%`)
              .limit(200),
            supabase
              .from('courses')
              .select('id')
              .or(`code.ilike.%${searchTerm}%,name.ilike.%${searchTerm}%`)
              .limit(200),
          ])
        : [
            { data: [], error: null },
            { data: [], error: null },
            { data: [], error: null },
          ];

    if (
      studentsMatchRes.error ||
      classesMatchRes.error ||
      coursesMatchRes.error
    ) {
      throw new EnrollmentServiceError('INTERNAL_ERROR');
    }

    const matchedCourseIds = (coursesMatchRes.data ?? []).map((c) =>
      String((c as Record<string, unknown>).id)
    );
    let classesByCourseIds: string[] = [];
    if (matchedCourseIds.length > 0) {
      const classesByCourseRes = await supabase
        .from('classes')
        .select('id')
        .in('course_id', matchedCourseIds)
        .limit(200);
      if (classesByCourseRes.error) {
        throw new EnrollmentServiceError('INTERNAL_ERROR');
      }
      classesByCourseIds = (classesByCourseRes.data ?? []).map((c) =>
        String((c as Record<string, unknown>).id)
      );
    }

    const matchedStudentIds = Array.from(
      new Set(
        (studentsMatchRes.data ?? []).map((s) =>
          String((s as Record<string, unknown>).id)
        )
      )
    );
    const matchedClassIds = Array.from(
      new Set([
        ...(classesMatchRes.data ?? []).map((c) =>
          String((c as Record<string, unknown>).id)
        ),
        ...classesByCourseIds,
      ])
    );

    const orClauses: string[] = [];
    if (matchedStudentIds.length > 0) {
      orClauses.push(`student_id.in.(${matchedStudentIds.join(',')})`);
    }
    if (matchedClassIds.length > 0) {
      orClauses.push(`class_id.in.(${matchedClassIds.join(',')})`);
    }
    if (searchUuid) {
      orClauses.push(`id.eq.${searchUuid}`);
    }

    if (orClauses.length === 0) {
      return emptyPaginatedResult<EnrollmentListItem>(page, pageSize);
    }

    orFilterClause = orClauses.join(',');
  }

  let query = supabase
    .from('enrollments')
    .select(
      'id, student_id, class_id, applied_fee, discount_percent, amount_due, created_by, created_at',
      { count: 'exact' }
    );

  if (params.studentId) {
    query = query.eq('student_id', params.studentId);
  }
  if (params.classId) {
    query = query.eq('class_id', params.classId);
  }
  if (orFilterClause) {
    query = query.or(orFilterClause);
  }

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    throw new EnrollmentServiceError('INTERNAL_ERROR');
  }

  const baseItems = (data ?? []).map((row) => normalizeEnrollmentRow(row));
  if (baseItems.length === 0) {
    const total = typeof count === 'number' ? count : 0;
    return {
      items: [],
      pagination: {
        page,
        pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      },
    };
  }

  const studentIds = Array.from(new Set(baseItems.map((e) => e.student_id)));
  const classIds = Array.from(new Set(baseItems.map((e) => e.class_id)));
  const enrollmentIds = baseItems.map((e) => e.id);

  const [studentsRes, classSeatsRes, balancesRes] = await Promise.all([
    supabase
      .from('students')
      .select('id, student_code, full_name, date_of_birth, phone')
      .in('id', studentIds),
    supabase
      .from('class_seats')
      .select(
        'class_id, code, course_id, start_date, max_students, schedule_text, status, enrolled_count, remaining_seats'
      )
      .in('class_id', classIds),
    role === 'advisor'
      ? supabase
          .from('enrollment_balances')
          .select('enrollment_id, total_paid, balance')
          .in('enrollment_id', enrollmentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (studentsRes.error || classSeatsRes.error || balancesRes.error) {
    throw new EnrollmentServiceError('INTERNAL_ERROR');
  }

  const studentById = new Map<string, Record<string, unknown>>();
  for (const s of (studentsRes.data ?? []) as Array<Record<string, unknown>>) {
    studentById.set(String(s.id), s);
  }

  const classSeatById = new Map<string, Record<string, unknown>>();
  const courseIds = new Set<string>();
  for (const cs of (classSeatsRes.data ?? []) as Array<
    Record<string, unknown>
  >) {
    classSeatById.set(String(cs.class_id), cs);
    if (typeof cs.course_id === 'string') {
      courseIds.add(cs.course_id);
    }
  }

  const courseById = new Map<string, Record<string, unknown>>();
  if (courseIds.size > 0) {
    const coursesRes = await supabase
      .from('courses')
      .select('id, code, name')
      .in('id', Array.from(courseIds));
    if (coursesRes.error) {
      throw new EnrollmentServiceError('INTERNAL_ERROR');
    }
    for (const c of (coursesRes.data ?? []) as Array<Record<string, unknown>>) {
      courseById.set(String(c.id), c);
    }
  }

  const balanceByEnrollmentId = new Map<
    string,
    { total_paid: number; balance: number }
  >();
  for (const b of (balancesRes.data ?? []) as Array<Record<string, unknown>>) {
    balanceByEnrollmentId.set(String(b.enrollment_id), {
      total_paid: toFiniteNumber(b.total_paid),
      balance: toFiniteNumber(b.balance),
    });
  }

  const items: EnrollmentListItem[] = baseItems.map((enr) => {
    const student = studentById.get(enr.student_id);
    const classSeat = classSeatById.get(enr.class_id);
    const courseId =
      classSeat && typeof classSeat.course_id === 'string'
        ? classSeat.course_id
        : null;
    const course = courseId ? courseById.get(courseId) : undefined;
    const balanceInfo = balanceByEnrollmentId.get(enr.id);

    const dob =
      student && typeof student.date_of_birth === 'string'
        ? student.date_of_birth
        : null;
    const age = dob ? calculateAgeInVietnam(dob, referenceDate) : null;

    return {
      ...enr,
      student_code: student ? String(student.student_code ?? '') : '',
      student_name: student ? String(student.full_name ?? '') : '',
      student_phone:
        student && typeof student.phone === 'string' ? student.phone : null,
      student_date_of_birth: dob,
      student_age: age !== null && Number.isFinite(age) ? age : null,
      class_code: classSeat ? String(classSeat.code ?? '') : '',
      course_id: courseId,
      course_code:
        course && typeof course.code === 'string' ? course.code : null,
      course_name: course ? String(course.name ?? '') : '',
      start_date:
        classSeat && typeof classSeat.start_date === 'string'
          ? classSeat.start_date
          : null,
      schedule_text:
        classSeat && typeof classSeat.schedule_text === 'string'
          ? classSeat.schedule_text
          : null,
      class_status:
        classSeat && typeof classSeat.status === 'string'
          ? (classSeat.status as ClassStatus)
          : null,
      enrolled_count: classSeat
        ? toNullableNumber(classSeat.enrolled_count)
        : null,
      max_students: classSeat ? toNullableNumber(classSeat.max_students) : null,
      remaining_seats: classSeat
        ? toNullableNumber(classSeat.remaining_seats)
        : null,
      discount_amount: Math.max(0, enr.applied_fee - enr.amount_due),
      total_paid: role === 'advisor' ? (balanceInfo?.total_paid ?? 0) : null,
      balance: role === 'advisor' ? (balanceInfo?.balance ?? enr.amount_due) : null,
    };
  });

  const total = typeof count === 'number' ? count : items.length;
  return {
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    },
  };
}

/**
 * Lấy chi tiết một lượt đăng ký lớp theo phạm vi vai trò (Tư vấn, Học vụ, Thu ngân).
 */
export async function getEnrollmentById(
  supabase: SupabaseClient,
  id: string,
  referenceDate: Date = new Date()
): Promise<EnrollmentDetail> {
  if (!isValidUuid(id)) {
    throw new EnrollmentServiceError(
      'VALIDATION_ERROR',
      'Mã đăng ký không hợp lệ',
      'id'
    );
  }

  const trimmedId = id.trim();
  const { role } = await authorizeEnrollmentReader(supabase);

  if (role === 'cashier') {
    const { data: balanceRow, error: balanceError } = await supabase
      .from('enrollment_balances')
      .select(
        'enrollment_id, student_id, student_code, student_name, class_id, class_code, course_name, applied_fee, discount_percent, amount_due, total_paid, balance, created_at'
      )
      .eq('enrollment_id', trimmedId)
      .maybeSingle();

    if (balanceError) {
      throw new EnrollmentServiceError('INTERNAL_ERROR');
    }
    if (!balanceRow) {
      throw new EnrollmentServiceError('NOT_FOUND', 'Không tìm thấy lượt đăng ký');
    }

    const bal = normalizeEnrollmentBalanceRow(
      balanceRow as Record<string, unknown>
    );

    const [cashierStudentRes, enrollmentMetaRes] = await Promise.all([
      supabase
        .from('cashier_students')
        .select('id, phone')
        .eq('id', bal.student_id)
        .maybeSingle(),
      supabase
        .from('enrollments')
        .select('id, created_by')
        .eq('id', trimmedId)
        .maybeSingle(),
    ]);

    if (cashierStudentRes.error || enrollmentMetaRes.error) {
      throw new EnrollmentServiceError('INTERNAL_ERROR');
    }

    const studentPhone =
      cashierStudentRes.data &&
      typeof (cashierStudentRes.data as Record<string, unknown>).phone === 'string'
        ? ((cashierStudentRes.data as Record<string, unknown>).phone as string)
        : null;
    const createdBy =
      enrollmentMetaRes.data &&
      typeof (enrollmentMetaRes.data as Record<string, unknown>).created_by ===
        'string'
        ? ((enrollmentMetaRes.data as Record<string, unknown>)
            .created_by as string)
        : '';

    return {
      id: bal.enrollment_id,
      student_id: bal.student_id,
      class_id: bal.class_id,
      applied_fee: bal.applied_fee,
      discount_percent: bal.discount_percent,
      amount_due: bal.amount_due,
      created_by: createdBy,
      created_at: bal.created_at,
      student_code: bal.student_code,
      student_name: bal.student_name,
      student_phone: studentPhone,
      student_date_of_birth: null,
      student_age: null,
      class_code: bal.class_code,
      course_id: null,
      course_code: null,
      course_name: bal.course_name,
      start_date: null,
      schedule_text: null,
      class_status: null,
      enrolled_count: null,
      max_students: null,
      remaining_seats: null,
      discount_amount: Math.max(0, bal.applied_fee - bal.amount_due),
      total_paid: bal.total_paid,
      balance: bal.balance,
      program_name: null,
      active_guardians: null,
    };
  }

  // Nhánh advisor & academic
  const { data: enrollmentData, error: enrollmentError } = await supabase
    .from('enrollments')
    .select(
      'id, student_id, class_id, applied_fee, discount_percent, amount_due, created_by, created_at'
    )
    .eq('id', trimmedId)
    .maybeSingle();

  if (enrollmentError) {
    throw new EnrollmentServiceError('INTERNAL_ERROR');
  }
  if (!enrollmentData) {
    throw new EnrollmentServiceError('NOT_FOUND', 'Không tìm thấy lượt đăng ký');
  }

  const enr = normalizeEnrollmentRow(enrollmentData);

  const [studentRes, guardiansRes, classSeatRes, balanceRes] = await Promise.all([
    supabase
      .from('students')
      .select('id, student_code, full_name, date_of_birth, phone')
      .eq('id', enr.student_id)
      .maybeSingle(),
    supabase
      .from('guardians')
      .select('id, full_name, relationship, phone')
      .eq('student_id', enr.student_id)
      .eq('is_active', true)
      .order('created_at', { ascending: true }),
    supabase
      .from('class_seats')
      .select(
        'class_id, code, course_id, start_date, max_students, schedule_text, status, enrolled_count, remaining_seats'
      )
      .eq('class_id', enr.class_id)
      .maybeSingle(),
    role === 'advisor'
      ? supabase
          .from('enrollment_balances')
          .select('enrollment_id, total_paid, balance')
          .eq('enrollment_id', enr.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (
    studentRes.error ||
    guardiansRes.error ||
    classSeatRes.error ||
    balanceRes.error
  ) {
    throw new EnrollmentServiceError('INTERNAL_ERROR');
  }

  const student = studentRes.data as Record<string, unknown> | null;
  const classSeat = classSeatRes.data as Record<string, unknown> | null;
  const courseId =
    classSeat && typeof classSeat.course_id === 'string'
      ? classSeat.course_id
      : null;

  let course: Record<string, unknown> | null = null;
  let programName: string | null = null;
  if (courseId) {
    const courseRes = await supabase
      .from('courses')
      .select('id, program_id, code, name')
      .eq('id', courseId)
      .maybeSingle();
    if (courseRes.error) {
      throw new EnrollmentServiceError('INTERNAL_ERROR');
    }
    course = courseRes.data as Record<string, unknown> | null;

    const programId =
      course && typeof course.program_id === 'string'
        ? course.program_id
        : null;
    if (programId) {
      const programRes = await supabase
        .from('programs')
        .select('id, name')
        .eq('id', programId)
        .maybeSingle();
      if (programRes.error) {
        throw new EnrollmentServiceError('INTERNAL_ERROR');
      }
      if (
        programRes.data &&
        typeof (programRes.data as Record<string, unknown>).name === 'string'
      ) {
        programName = (programRes.data as Record<string, unknown>)
          .name as string;
      }
    }
  }

  const dob =
    student && typeof student.date_of_birth === 'string'
      ? student.date_of_birth
      : null;
  const age = dob ? calculateAgeInVietnam(dob, referenceDate) : null;

  const activeGuardians: EnrollmentGuardianSummary[] = (
    (guardiansRes.data ?? []) as Array<Record<string, unknown>>
  ).map((g) => ({
    id: String(g.id),
    full_name: String(g.full_name ?? ''),
    relationship: String(g.relationship ?? ''),
    phone: String(g.phone ?? ''),
  }));

  const balanceRecord = balanceRes.data as Record<string, unknown> | null;

  return {
    ...enr,
    student_code: student ? String(student.student_code ?? '') : '',
    student_name: student ? String(student.full_name ?? '') : '',
    student_phone:
      student && typeof student.phone === 'string' ? student.phone : null,
    student_date_of_birth: dob,
    student_age: age !== null && Number.isFinite(age) ? age : null,
    class_code: classSeat ? String(classSeat.code ?? '') : '',
    course_id: courseId,
    course_code: course && typeof course.code === 'string' ? course.code : null,
    course_name: course ? String(course.name ?? '') : '',
    start_date:
      classSeat && typeof classSeat.start_date === 'string'
        ? classSeat.start_date
        : null,
    schedule_text:
      classSeat && typeof classSeat.schedule_text === 'string'
        ? classSeat.schedule_text
        : null,
    class_status:
      classSeat && typeof classSeat.status === 'string'
        ? (classSeat.status as ClassStatus)
        : null,
    enrolled_count: classSeat
      ? toNullableNumber(classSeat.enrolled_count)
      : null,
    max_students: classSeat ? toNullableNumber(classSeat.max_students) : null,
    remaining_seats: classSeat
      ? toNullableNumber(classSeat.remaining_seats)
      : null,
    discount_amount: Math.max(0, enr.applied_fee - enr.amount_due),
    total_paid:
      role === 'advisor'
        ? balanceRecord
          ? toFiniteNumber(balanceRecord.total_paid)
          : 0
        : null,
    balance:
      role === 'advisor'
        ? balanceRecord
          ? toFiniteNumber(balanceRecord.balance)
          : enr.amount_due
        : null,
    program_name: programName,
    active_guardians: activeGuardians,
  };
}
