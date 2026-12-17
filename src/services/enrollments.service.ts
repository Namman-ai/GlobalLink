import type { SupabaseClient } from '@supabase/supabase-js';
import { calculateAgeInVietnam, isValidUuid } from '@/lib/api/validators';
import type { ErrorCode, PaginatedResult } from '@/types/api';
import type { Enrollment, UserRole } from '@/types/database';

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

/**
 * Lấy danh sách đăng ký lớp có phân trang và lọc theo học viên / lớp học.
 * Chỉ cấp quyền đọc cho Tư vấn, Học vụ và Thu ngân đang hoạt động.
 */
export async function listEnrollments(
  supabase: SupabaseClient,
  params: ListEnrollmentsParams
): Promise<PaginatedResult<Enrollment>> {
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
