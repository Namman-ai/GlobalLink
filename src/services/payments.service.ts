import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidUuid } from '@/lib/api/validators';
import { isValidIsoCalendarDate } from '@/services/students.service';
import type { ErrorCode, PaginatedResult } from '@/types/api';
import type { Payment, PaymentMethod } from '@/types/database';

export const ALLOWED_PAYMENT_METHODS = ['cash', 'bank_transfer'] as const;

export const MAX_PAYMENT_NOTE_LENGTH = 500;
const MAX_PAYMENT_AMOUNT = 99_999_999_999_999;

export interface CreatePaymentInput {
  enrollmentId: string;
  amount: number;
  method: PaymentMethod;
  note: string | null;
}

export interface CreatedPaymentResult extends Payment {
  student_id: string | null;
  student_code: string | null;
  student_name: string | null;
  student_phone: string | null;
  class_id: string | null;
  class_code: string | null;
  course_name: string | null;
  amount_due: number | null;
  total_paid: number | null;
  balance: number | null;
  created_by_name: string | null;
}

export interface PaymentListItem extends Payment {
  student_id: string;
  student_code: string;
  student_name: string;
  student_phone: string | null;
  class_id: string;
  class_code: string;
  course_name: string;
  applied_fee: number;
  discount_percent: number;
  amount_due: number;
  enrollment_total_paid: number;
  enrollment_balance: number;
  created_by_name: string | null;
}

export interface PaymentDetail extends PaymentListItem {
  balance_after_payment: number | null;
}

export interface PaymentListSummary {
  total_amount: number;
  cash_amount: number;
  bank_transfer_amount: number;
  receipt_count: number;
}

export interface ListPaymentsParams {
  page: number;
  pageSize: number;
  search?: string;
  enrollmentId?: string;
  studentId?: string;
  method?: PaymentMethod;
  date?: string;
}

export interface ListPaymentsResult extends PaginatedResult<PaymentListItem> {
  summary: PaymentListSummary;
}

export type ValidateCreatePaymentResult =
  | { ok: true; data: CreatePaymentInput }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export class PaymentServiceError extends Error {
  readonly code: ErrorCode;
  readonly field?: string;
  readonly overrideMessage?: string;
  readonly currentBalance?: number;

  constructor(
    code: ErrorCode,
    overrideMessage?: string,
    field?: string,
    currentBalance?: number
  ) {
    super(overrideMessage ?? code);
    this.name = 'PaymentServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
    this.currentBalance = currentBalance;
  }
}

const VND_FORMATTER = new Intl.NumberFormat('vi-VN');

function formatVndPlain(amount: number): string {
  return `${VND_FORMATTER.format(Math.round(amount))} đ`;
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return (
    typeof value === 'string' &&
    (ALLOWED_PAYMENT_METHODS as readonly string[]).includes(value)
  );
}

/**
 * Tạo mã hiển thị ngắn gọn cho phiếu thu từ UUID (`PT-XXXXXXXX`).
 */
export function formatPaymentCode(id: string): string {
  const compact = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return compact ? `PT-${compact}` : id;
}

function formatEnrollmentDisplayCode(id: string): string {
  const compact = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return compact ? `DK-${compact}` : id;
}

/**
 * Tính số còn nợ theo công thức mục 2.5.2 (SRS):
 * `Số còn phải thanh toán = Số phải thu − Tổng các phiếu thu của đăng ký đó`.
 */
export function calculateRemainingBalance(
  amountDue: number,
  totalPaid: number
): number {
  if (
    typeof amountDue !== 'number' ||
    !Number.isFinite(amountDue) ||
    amountDue < 0
  ) {
    throw new PaymentServiceError(
      'VALIDATION_ERROR',
      'Số phải thu không hợp lệ',
      'amount_due'
    );
  }

  if (
    typeof totalPaid !== 'number' ||
    !Number.isFinite(totalPaid) ||
    totalPaid < 0
  ) {
    throw new PaymentServiceError(
      'VALIDATION_ERROR',
      'Tổng đã thu không hợp lệ',
      'total_paid'
    );
  }

  return Math.round(amountDue) - Math.round(totalPaid);
}

/**
 * Kiểm tra dữ liệu đầu vào của `POST /api/payments`.
 */
export function validateCreatePaymentPayload(
  body: unknown
): ValidateCreatePaymentResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Dữ liệu lập phiếu thu phải là đối tượng JSON hợp lệ',
    };
  }

  const record = body as Record<string, unknown>;
  const rawEnrollmentId =
    record.enrollment_id !== undefined
      ? record.enrollment_id
      : record.enrollmentId;

  if (!isValidUuid(rawEnrollmentId)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Mã lượt đăng ký không hợp lệ',
      field: 'enrollment_id',
    };
  }

  const rawAmount = record.amount;
  if (typeof rawAmount !== 'number' || !Number.isFinite(rawAmount)) {
    return {
      ok: false,
      code: 'INVALID_AMOUNT',
      message: 'Số tiền thu phải là số nguyên dương (VNĐ)',
      field: 'amount',
    };
  }

  if (rawAmount <= 0) {
    return {
      ok: false,
      code: 'INVALID_AMOUNT',
      message: 'Số tiền phải lớn hơn 0',
      field: 'amount',
    };
  }

  if (!Number.isInteger(rawAmount) || rawAmount > MAX_PAYMENT_AMOUNT) {
    return {
      ok: false,
      code: 'INVALID_AMOUNT',
      message: 'Số tiền thu phải là số nguyên đồng hợp lệ',
      field: 'amount',
    };
  }

  const rawMethod =
    typeof record.method === 'string' ? record.method.trim() : record.method;
  if (!isPaymentMethod(rawMethod)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message:
        'Phương thức thanh toán phải là Tiền mặt (cash) hoặc Chuyển khoản (bank_transfer)',
      field: 'method',
    };
  }

  let normalizedNote: string | null = null;
  if (record.note !== undefined && record.note !== null) {
    if (typeof record.note !== 'string') {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Ghi chú phiếu thu phải là chuỗi ký tự hợp lệ',
        field: 'note',
      };
    }
    const trimmedNote = record.note.trim();
    if (trimmedNote.length > MAX_PAYMENT_NOTE_LENGTH) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: `Ghi chú không được vượt quá ${MAX_PAYMENT_NOTE_LENGTH} ký tự`,
        field: 'note',
      };
    }
    normalizedNote = trimmedNote.length > 0 ? trimmedNote : null;
  }

  return {
    ok: true,
    data: {
      enrollmentId: rawEnrollmentId.trim(),
      amount: rawAmount,
      method: rawMethod,
      note: normalizedNote,
    },
  };
}

export function parsePaymentMethodFilter(
  raw: string | null
): PaymentMethod | 'all' | null {
  if (raw === null) {
    return 'all';
  }
  const normalized = raw.trim();
  if (normalized === '' || normalized === 'all') {
    return 'all';
  }
  if (isPaymentMethod(normalized)) {
    return normalized;
  }
  return null;
}

export interface ParsedDateFilter {
  date: string;
  startIso: string;
  endIso: string;
}

export function parsePaymentDateFilter(
  raw: string | null
): ParsedDateFilter | 'all' | null {
  if (raw === null) {
    return 'all';
  }
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === 'all') {
    return 'all';
  }
  if (!isValidIsoCalendarDate(trimmed)) {
    return null;
  }

  const [year, month, day] = trimmed.split('-').map(Number);
  const nextUtc = new Date(Date.UTC(year, month - 1, day + 1));
  const nextDate = nextUtc.toISOString().slice(0, 10);

  return {
    date: trimmed,
    startIso: `${trimmed}T00:00:00+07:00`,
    endIso: `${nextDate}T00:00:00+07:00`,
  };
}

/**
 * Chuyển lỗi kỹ thuật từ hàm RPC `create_payment` / PostgreSQL sang lỗi nghiệp vụ rõ ràng.
 */
export function mapPaymentRpcError(error: {
  message?: string | null;
  code?: string | null;
  details?: string | null;
}): PaymentServiceError {
  const message = (error.message ?? '').trim();
  const details = (error.details ?? '').trim();

  switch (message) {
    case 'UNAUTHORIZED':
      return new PaymentServiceError('UNAUTHORIZED');
    case 'FORBIDDEN':
      return new PaymentServiceError(
        'FORBIDDEN',
        'Chỉ thu ngân đang hoạt động mới được lập phiếu thu'
      );
    case 'INVALID_AMOUNT':
      return new PaymentServiceError(
        'INVALID_AMOUNT',
        'Số tiền phải lớn hơn 0',
        'amount'
      );
    case 'NOT_FOUND': {
      if (details.includes('ENROLLMENT_NOT_FOUND')) {
        return new PaymentServiceError(
          'NOT_FOUND',
          'Không tìm thấy lượt đăng ký',
          'enrollment_id'
        );
      }
      return new PaymentServiceError('NOT_FOUND');
    }
    case 'AMOUNT_EXCEEDS_BALANCE': {
      const balanceMatch = /CURRENT_BALANCE=(\d+)/.exec(details);
      if (balanceMatch) {
        const currentBalance = Number(balanceMatch[1]);
        if (currentBalance <= 0) {
          return new PaymentServiceError(
            'AMOUNT_EXCEEDS_BALANCE',
            'Đăng ký này đã thu đủ học phí (số còn nợ hiện tại là 0 đ)',
            'amount',
            0
          );
        }
        return new PaymentServiceError(
          'AMOUNT_EXCEEDS_BALANCE',
          `Số tiền vượt số còn nợ hiện tại (${formatVndPlain(currentBalance)})`,
          'amount',
          currentBalance
        );
      }
      return new PaymentServiceError(
        'AMOUNT_EXCEEDS_BALANCE',
        undefined,
        'amount'
      );
    }
    case 'VALIDATION_ERROR': {
      if (details.includes('ENROLLMENT_REQUIRED')) {
        return new PaymentServiceError(
          'VALIDATION_ERROR',
          'Mã lượt đăng ký không hợp lệ',
          'enrollment_id'
        );
      }
      if (details.includes('INVALID_PAYMENT_METHOD')) {
        return new PaymentServiceError(
          'VALIDATION_ERROR',
          'Phương thức thanh toán không hợp lệ',
          'method'
        );
      }
      if (details.includes('NOTE_TOO_LONG')) {
        return new PaymentServiceError(
          'VALIDATION_ERROR',
          `Ghi chú không được vượt quá ${MAX_PAYMENT_NOTE_LENGTH} ký tự`,
          'note'
        );
      }
      return new PaymentServiceError('VALIDATION_ERROR');
    }
    case 'PAYMENT_IMMUTABLE':
      return new PaymentServiceError(
        'FORBIDDEN',
        'Phiếu thu đã lập không được sửa hoặc xóa (BR12)'
      );
    default:
      break;
  }

  switch (error.code) {
    case '42501':
      return new PaymentServiceError('FORBIDDEN');
    case '22P02':
      return new PaymentServiceError('VALIDATION_ERROR');
    case '23503':
      return new PaymentServiceError(
        'NOT_FOUND',
        'Không tìm thấy lượt đăng ký',
        'enrollment_id'
      );
    case '23514':
      if (message.includes('amount')) {
        return new PaymentServiceError(
          'INVALID_AMOUNT',
          'Số tiền phải lớn hơn 0',
          'amount'
        );
      }
      return new PaymentServiceError('VALIDATION_ERROR');
    default:
      return new PaymentServiceError('INTERNAL_ERROR');
  }
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizePaymentRow(row: unknown): Payment {
  const candidate = Array.isArray(row) ? row[0] : row;
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    throw new PaymentServiceError('INTERNAL_ERROR');
  }

  const record = candidate as Record<string, unknown>;
  const amount = Number(record.amount);

  if (
    typeof record.id !== 'string' ||
    typeof record.enrollment_id !== 'string' ||
    !Number.isFinite(amount) ||
    !isPaymentMethod(record.method) ||
    typeof record.paid_at !== 'string' ||
    typeof record.created_by !== 'string' ||
    typeof record.created_at !== 'string'
  ) {
    throw new PaymentServiceError('INTERNAL_ERROR');
  }

  return {
    id: record.id,
    enrollment_id: record.enrollment_id,
    amount,
    method: record.method,
    paid_at: record.paid_at,
    note: typeof record.note === 'string' ? record.note : null,
    created_by: record.created_by,
    created_at: record.created_at,
  };
}

interface NormalizedBalanceSnapshot {
  enrollment_id: string;
  student_id: string;
  student_code: string;
  student_name: string;
  class_id: string;
  class_code: string;
  course_name: string;
  applied_fee: number;
  discount_percent: number;
  amount_due: number;
  total_paid: number;
  balance: number;
}

function normalizeBalanceRow(
  row: Record<string, unknown>
): NormalizedBalanceSnapshot {
  return {
    enrollment_id: String(row.enrollment_id ?? ''),
    student_id: String(row.student_id ?? ''),
    student_code: String(row.student_code ?? ''),
    student_name: String(row.student_name ?? ''),
    class_id: String(row.class_id ?? ''),
    class_code: String(row.class_code ?? ''),
    course_name: String(row.course_name ?? ''),
    applied_fee: toFiniteNumber(row.applied_fee),
    discount_percent: toFiniteNumber(row.discount_percent),
    amount_due: toFiniteNumber(row.amount_due),
    total_paid: toFiniteNumber(row.total_paid),
    balance: toFiniteNumber(row.balance),
  };
}

async function authorizeCashier(
  supabase: SupabaseClient
): Promise<{ userId: string; fullName: string }> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new PaymentServiceError('UNAUTHORIZED');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    throw new PaymentServiceError('INTERNAL_ERROR');
  }

  if (!profile || profile.is_active !== true || profile.role !== 'cashier') {
    throw new PaymentServiceError(
      'FORBIDDEN',
      'Chỉ thu ngân đang hoạt động mới được truy cập phiếu thu'
    );
  }

  return {
    userId: user.id,
    fullName:
      typeof profile.full_name === 'string' && profile.full_name.trim()
        ? profile.full_name.trim()
        : 'Thu ngân',
  };
}

function emptySummary(): PaymentListSummary {
  return {
    total_amount: 0,
    cash_amount: 0,
    bank_transfer_amount: 0,
    receipt_count: 0,
  };
}

const PAYMENT_COLUMNS =
  'id, enrollment_id, amount, method, paid_at, note, created_by, created_at';

const BALANCE_COLUMNS =
  'enrollment_id, student_id, student_code, student_name, class_id, class_code, course_name, applied_fee, discount_percent, amount_due, total_paid, balance';

/**
 * Kiểm tra quyền Thu ngân và gọi RPC `create_payment` để ghi phiếu thu trong một giao dịch (BR11–BR13).
 * Làm giàu thêm thông tin học viên/lớp/công nợ mới theo cơ chế best-effort sau khi RPC đã commit.
 */
export async function createPaymentWithChecks(
  supabase: SupabaseClient,
  input: CreatePaymentInput
): Promise<CreatedPaymentResult> {
  const cashier = await authorizeCashier(supabase);

  if (!isValidUuid(input.enrollmentId)) {
    throw new PaymentServiceError(
      'VALIDATION_ERROR',
      'Mã lượt đăng ký không hợp lệ',
      'enrollment_id'
    );
  }

  if (
    typeof input.amount !== 'number' ||
    !Number.isFinite(input.amount) ||
    !Number.isInteger(input.amount) ||
    input.amount <= 0
  ) {
    throw new PaymentServiceError(
      'INVALID_AMOUNT',
      'Số tiền phải lớn hơn 0',
      'amount'
    );
  }

  if (!isPaymentMethod(input.method)) {
    throw new PaymentServiceError(
      'VALIDATION_ERROR',
      'Phương thức thanh toán không hợp lệ',
      'method'
    );
  }

  const trimmedNote = input.note ? input.note.trim() : null;
  if (trimmedNote && trimmedNote.length > MAX_PAYMENT_NOTE_LENGTH) {
    throw new PaymentServiceError(
      'VALIDATION_ERROR',
      `Ghi chú không được vượt quá ${MAX_PAYMENT_NOTE_LENGTH} ký tự`,
      'note'
    );
  }

  const { data: rpcData, error: rpcError } = await supabase.rpc(
    'create_payment',
    {
      p_enrollment_id: input.enrollmentId.trim(),
      p_amount: input.amount,
      p_method: input.method,
      p_note: trimmedNote && trimmedNote.length > 0 ? trimmedNote : null,
    }
  );

  if (rpcError) {
    throw mapPaymentRpcError(rpcError);
  }

  const payment = normalizePaymentRow(rpcData);

  const enriched: CreatedPaymentResult = {
    ...payment,
    student_id: null,
    student_code: null,
    student_name: null,
    student_phone: null,
    class_id: null,
    class_code: null,
    course_name: null,
    amount_due: null,
    total_paid: null,
    balance: null,
    created_by_name:
      payment.created_by === cashier.userId ? cashier.fullName : null,
  };

  // Best-effort: phiếu thu đã được ghi thành công trong DB, lỗi làm giàu không làm fail response.
  try {
    const { data: balanceRow } = await supabase
      .from('enrollment_balances')
      .select(BALANCE_COLUMNS)
      .eq('enrollment_id', payment.enrollment_id)
      .maybeSingle();

    if (balanceRow) {
      const bal = normalizeBalanceRow(balanceRow as Record<string, unknown>);
      enriched.student_id = bal.student_id || null;
      enriched.student_code = bal.student_code || null;
      enriched.student_name = bal.student_name || null;
      enriched.class_id = bal.class_id || null;
      enriched.class_code = bal.class_code || null;
      enriched.course_name = bal.course_name || null;
      enriched.amount_due = bal.amount_due;
      enriched.total_paid = bal.total_paid;
      enriched.balance = bal.balance;

      if (bal.student_id) {
        const { data: studentRow } = await supabase
          .from('cashier_students')
          .select('id, phone')
          .eq('id', bal.student_id)
          .maybeSingle();
        if (
          studentRow &&
          typeof (studentRow as Record<string, unknown>).phone === 'string'
        ) {
          enriched.student_phone = (studentRow as Record<string, unknown>)
            .phone as string;
        }
      }
    }
  } catch {
    // Giữ nguyên bản ghi phiếu thu đã commit
  }

  return enriched;
}

/**
 * Liệt kê danh sách phiếu thu (chỉ Thu ngân), hỗ trợ lọc theo phương thức, ngày thu, học viên, đăng ký và tìm kiếm.
 */
export async function listPaymentsWithDetails(
  supabase: SupabaseClient,
  params: ListPaymentsParams
): Promise<ListPaymentsResult> {
  const cashier = await authorizeCashier(supabase);

  const page = Math.max(1, Math.floor(params.page || 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize || 20)));

  let parsedDate: ParsedDateFilter | null = null;
  if (params.date && params.date.trim() !== '') {
    const res = parsePaymentDateFilter(params.date);
    if (!res || res === 'all') {
      throw new PaymentServiceError(
        'VALIDATION_ERROR',
        'Ngày lọc không hợp lệ (định dạng YYYY-MM-DD)',
        'date'
      );
    }
    parsedDate = res;
  }

  let studentEnrollmentIds: string[] | null = null;
  if (params.studentId) {
    if (!isValidUuid(params.studentId)) {
      throw new PaymentServiceError(
        'VALIDATION_ERROR',
        'Mã học viên không hợp lệ',
        'student_id'
      );
    }

    const { data: studentBalances, error: studentBalErr } = await supabase
      .from('enrollment_balances')
      .select('enrollment_id')
      .eq('student_id', params.studentId.trim());

    if (studentBalErr) {
      throw new PaymentServiceError('INTERNAL_ERROR');
    }

    studentEnrollmentIds = (studentBalances ?? [])
      .map((row) => String((row as Record<string, unknown>).enrollment_id ?? ''))
      .filter(Boolean);

    if (studentEnrollmentIds.length === 0) {
      return {
        items: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 },
        summary: emptySummary(),
      };
    }

    if (
      params.enrollmentId &&
      !studentEnrollmentIds.includes(params.enrollmentId.trim())
    ) {
      return {
        items: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 },
        summary: emptySummary(),
      };
    }
  }

  let query = supabase.from('payments').select(PAYMENT_COLUMNS);

  if (params.enrollmentId) {
    if (!isValidUuid(params.enrollmentId)) {
      throw new PaymentServiceError(
        'VALIDATION_ERROR',
        'Mã đăng ký không hợp lệ',
        'enrollment_id'
      );
    }
    query = query.eq('enrollment_id', params.enrollmentId.trim());
  } else if (studentEnrollmentIds) {
    query = query.in('enrollment_id', studentEnrollmentIds);
  }

  if (params.method) {
    if (!isPaymentMethod(params.method)) {
      throw new PaymentServiceError(
        'VALIDATION_ERROR',
        'Phương thức thanh toán không hợp lệ',
        'method'
      );
    }
    query = query.eq('method', params.method);
  }

  if (parsedDate) {
    query = query
      .gte('paid_at', parsedDate.startIso)
      .lt('paid_at', parsedDate.endIso);
  }

  const { data: paymentRows, error: paymentsError } = await query
    .order('paid_at', { ascending: false })
    .order('created_at', { ascending: false });

  if (paymentsError) {
    throw new PaymentServiceError('INTERNAL_ERROR');
  }

  const basePayments = (paymentRows ?? []).map((row) =>
    normalizePaymentRow(row)
  );

  if (basePayments.length === 0) {
    return {
      items: [],
      pagination: { page, pageSize, total: 0, totalPages: 0 },
      summary: emptySummary(),
    };
  }

  const enrollmentIds = Array.from(
    new Set(basePayments.map((p) => p.enrollment_id))
  );
  const creatorIds = Array.from(
    new Set(basePayments.map((p) => p.created_by))
  );

  const [balancesRes, profilesRes] = await Promise.all([
    supabase
      .from('enrollment_balances')
      .select(BALANCE_COLUMNS)
      .in('enrollment_id', enrollmentIds),
    supabase.from('profiles').select('id, full_name').in('id', creatorIds),
  ]);

  if (balancesRes.error) {
    throw new PaymentServiceError('INTERNAL_ERROR');
  }

  const balanceByEnrollmentId = new Map<string, NormalizedBalanceSnapshot>();
  const studentIds = new Set<string>();
  for (const row of (balancesRes.data ?? []) as Array<Record<string, unknown>>) {
    const bal = normalizeBalanceRow(row);
    balanceByEnrollmentId.set(bal.enrollment_id, bal);
    if (bal.student_id) {
      studentIds.add(bal.student_id);
    }
  }

  const phoneByStudentId = new Map<string, string | null>();
  if (studentIds.size > 0) {
    const { data: studentRows, error: studentError } = await supabase
      .from('cashier_students')
      .select('id, phone')
      .in('id', Array.from(studentIds));

    if (studentError) {
      throw new PaymentServiceError('INTERNAL_ERROR');
    }

    for (const s of (studentRows ?? []) as Array<Record<string, unknown>>) {
      phoneByStudentId.set(
        String(s.id),
        typeof s.phone === 'string' ? s.phone : null
      );
    }
  }

  const creatorNameById = new Map<string, string>();
  creatorNameById.set(cashier.userId, cashier.fullName);
  if (!profilesRes.error) {
    for (const p of (profilesRes.data ?? []) as Array<
      Record<string, unknown>
    >) {
      if (typeof p.id === 'string' && typeof p.full_name === 'string') {
        creatorNameById.set(p.id, p.full_name);
      }
    }
  }

  const enrichedItems: PaymentListItem[] = basePayments.map((payment) => {
    const bal = balanceByEnrollmentId.get(payment.enrollment_id);
    return {
      ...payment,
      student_id: bal?.student_id ?? '',
      student_code: bal?.student_code ?? '',
      student_name: bal?.student_name ?? '',
      student_phone: bal?.student_id
        ? (phoneByStudentId.get(bal.student_id) ?? null)
        : null,
      class_id: bal?.class_id ?? '',
      class_code: bal?.class_code ?? '',
      course_name: bal?.course_name ?? '',
      applied_fee: bal?.applied_fee ?? 0,
      discount_percent: bal?.discount_percent ?? 0,
      amount_due: bal?.amount_due ?? 0,
      enrollment_total_paid: bal?.total_paid ?? 0,
      enrollment_balance: bal?.balance ?? 0,
      created_by_name: creatorNameById.get(payment.created_by) ?? null,
    };
  });

  const searchNeedle = (params.search ?? '').trim().toLowerCase();
  const filteredItems = searchNeedle
    ? enrichedItems.filter((item) => {
        const haystacks = [
          formatPaymentCode(item.id),
          item.id,
          formatEnrollmentDisplayCode(item.enrollment_id),
          item.enrollment_id,
          item.student_code,
          item.student_name,
          item.student_phone ?? '',
          item.class_code,
          item.course_name,
          item.note ?? '',
        ];
        return haystacks.some((text) =>
          text.toLowerCase().includes(searchNeedle)
        );
      })
    : enrichedItems;

  const summary = filteredItems.reduce<PaymentListSummary>(
    (acc, item) => {
      acc.total_amount += item.amount;
      if (item.method === 'cash') {
        acc.cash_amount += item.amount;
      } else if (item.method === 'bank_transfer') {
        acc.bank_transfer_amount += item.amount;
      }
      acc.receipt_count += 1;
      return acc;
    },
    emptySummary()
  );

  const total = filteredItems.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  const paginatedItems = filteredItems.slice(start, start + pageSize);

  return {
    items: paginatedItems,
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
    },
    summary,
  };
}

/**
 * Lấy chi tiết một phiếu thu (chỉ Thu ngân), kèm số còn nợ ngay sau lần thu này.
 */
export async function getPaymentById(
  supabase: SupabaseClient,
  id: string
): Promise<PaymentDetail> {
  if (!isValidUuid(id)) {
    throw new PaymentServiceError(
      'VALIDATION_ERROR',
      'Mã phiếu thu không hợp lệ',
      'id'
    );
  }

  const cashier = await authorizeCashier(supabase);
  const trimmedId = id.trim();

  const { data: paymentRow, error: paymentError } = await supabase
    .from('payments')
    .select(PAYMENT_COLUMNS)
    .eq('id', trimmedId)
    .maybeSingle();

  if (paymentError) {
    throw new PaymentServiceError('INTERNAL_ERROR');
  }

  if (!paymentRow) {
    throw new PaymentServiceError('NOT_FOUND', 'Không tìm thấy phiếu thu');
  }

  const payment = normalizePaymentRow(paymentRow);

  const [balanceRes, siblingPaymentsRes, creatorProfileRes] = await Promise.all(
    [
      supabase
        .from('enrollment_balances')
        .select(BALANCE_COLUMNS)
        .eq('enrollment_id', payment.enrollment_id)
        .maybeSingle(),
      supabase
        .from('payments')
        .select('id, amount, paid_at, created_at')
        .eq('enrollment_id', payment.enrollment_id)
        .order('paid_at', { ascending: true })
        .order('created_at', { ascending: true })
        .order('id', { ascending: true }),
      supabase
        .from('profiles')
        .select('id, full_name')
        .eq('id', payment.created_by)
        .maybeSingle(),
    ]
  );

  if (balanceRes.error || siblingPaymentsRes.error) {
    throw new PaymentServiceError('INTERNAL_ERROR');
  }

  const bal = balanceRes.data
    ? normalizeBalanceRow(balanceRes.data as Record<string, unknown>)
    : null;

  let studentPhone: string | null = null;
  if (bal?.student_id) {
    const { data: studentRow, error: studentError } = await supabase
      .from('cashier_students')
      .select('id, phone')
      .eq('id', bal.student_id)
      .maybeSingle();
    if (studentError) {
      throw new PaymentServiceError('INTERNAL_ERROR');
    }
    if (
      studentRow &&
      typeof (studentRow as Record<string, unknown>).phone === 'string'
    ) {
      studentPhone = (studentRow as Record<string, unknown>).phone as string;
    }
  }

  let balanceAfterPayment: number | null = null;
  if (bal) {
    let cumulativePaid = 0;
    let foundSelf = false;
    for (const row of (siblingPaymentsRes.data ?? []) as Array<
      Record<string, unknown>
    >) {
      cumulativePaid += toFiniteNumber(row.amount);
      if (String(row.id) === payment.id) {
        foundSelf = true;
        break;
      }
    }
    if (foundSelf) {
      balanceAfterPayment = Math.max(0, bal.amount_due - cumulativePaid);
    }
  }

  let createdByName: string | null =
    payment.created_by === cashier.userId ? cashier.fullName : null;
  if (
    !creatorProfileRes.error &&
    creatorProfileRes.data &&
    typeof (creatorProfileRes.data as Record<string, unknown>).full_name ===
      'string'
  ) {
    createdByName = (creatorProfileRes.data as Record<string, unknown>)
      .full_name as string;
  }

  return {
    ...payment,
    student_id: bal?.student_id ?? '',
    student_code: bal?.student_code ?? '',
    student_name: bal?.student_name ?? '',
    student_phone: studentPhone,
    class_id: bal?.class_id ?? '',
    class_code: bal?.class_code ?? '',
    course_name: bal?.course_name ?? '',
    applied_fee: bal?.applied_fee ?? 0,
    discount_percent: bal?.discount_percent ?? 0,
    amount_due: bal?.amount_due ?? 0,
    enrollment_total_paid: bal?.total_paid ?? 0,
    enrollment_balance: bal?.balance ?? 0,
    created_by_name: createdByName,
    balance_after_payment: balanceAfterPayment,
  };
}
