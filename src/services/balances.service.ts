import type { SupabaseClient } from '@supabase/supabase-js';
import { isValidUuid } from '@/lib/api/validators';
import type { ErrorCode } from '@/types/api';
import type {
  CashierStudent,
  EnrollmentBalance,
  PaymentMethod,
} from '@/types/database';

export const ALLOWED_BALANCE_STATUS_FILTERS = [
  'all',
  'outstanding',
  'unpaid',
  'partial',
  'paid',
] as const;

export const ALLOWED_BALANCE_SORT_OPTIONS = [
  'balance_desc',
  'balance_asc',
  'newest',
  'name_asc',
] as const;

export const ALLOWED_BALANCE_VIEW_MODES = ['students', 'enrollments'] as const;

export type BalancePaymentStatus = 'unpaid' | 'partial' | 'paid';
export type BalanceStatusFilter = (typeof ALLOWED_BALANCE_STATUS_FILTERS)[number];
export type BalanceSortBy = (typeof ALLOWED_BALANCE_SORT_OPTIONS)[number];
export type BalanceViewMode = (typeof ALLOWED_BALANCE_VIEW_MODES)[number];
export type BalanceReaderRole = 'advisor' | 'cashier';

export interface BalanceEnrollmentItem extends EnrollmentBalance {
  discount_amount: number;
  student_phone: string | null;
  payment_status: BalancePaymentStatus;
}

export interface StudentBalanceSummary {
  student_id: string;
  student_code: string;
  student_name: string;
  student_phone: string | null;
  enrollment_count: number;
  open_enrollment_count: number;
  total_applied_fee: number;
  total_discount_amount: number;
  total_amount_due: number;
  total_paid: number;
  total_balance: number;
  payment_status: BalancePaymentStatus;
  latest_enrollment_at: string;
  enrollments: BalanceEnrollmentItem[];
}

export interface BalanceAggregateSummary {
  student_count: number;
  unpaid_student_count: number;
  enrollment_count: number;
  open_enrollment_count: number;
  total_applied_fee: number;
  total_discount_amount: number;
  total_amount_due: number;
  total_paid: number;
  total_balance: number;
}

export interface BalanceClassFacet {
  class_id: string;
  class_code: string;
  course_name: string;
}

export interface BalancePaymentHistoryItem {
  id: string;
  amount: number;
  method: PaymentMethod;
  paid_at: string;
  note: string | null;
  created_by: string;
  created_at: string;
}

export interface BalanceEnrollmentDetail extends BalanceEnrollmentItem {
  role: BalanceReaderRole;
  payments: BalancePaymentHistoryItem[] | null;
}

export interface ListBalancesParams {
  page: number;
  pageSize: number;
  view?: BalanceViewMode;
  search?: string;
  studentId?: string;
  classId?: string;
  status?: BalanceStatusFilter;
  sort?: BalanceSortBy;
}

export interface ListBalancesResult {
  view: BalanceViewMode;
  role: BalanceReaderRole;
  items: BalanceEnrollmentItem[];
  students: StudentBalanceSummary[];
  student_info: CashierStudent | null;
  summary: BalanceAggregateSummary;
  facets: {
    classes: BalanceClassFacet[];
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export class BalanceServiceError extends Error {
  readonly code: ErrorCode;
  readonly field?: string;
  readonly overrideMessage?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'BalanceServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

const BALANCE_COLUMNS =
  'enrollment_id, student_id, student_code, student_name, class_id, class_code, course_name, applied_fee, discount_percent, amount_due, total_paid, balance, created_at';

const CASHIER_STUDENT_COLUMNS = 'id, student_code, full_name, phone';

const PAYMENT_HISTORY_COLUMNS =
  'id, amount, method, paid_at, note, created_by, created_at';

function toFiniteNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function isPaymentMethodValue(value: unknown): value is PaymentMethod {
  return value === 'cash' || value === 'bank_transfer';
}

/**
 * Xác định trạng thái thanh toán của một khoản đăng ký hoặc tổng hợp học viên.
 */
export function deriveBalancePaymentStatus(
  amountDue: number,
  totalPaid: number,
  balance: number
): BalancePaymentStatus {
  const roundedBalance = Math.round(balance);
  const roundedPaid = Math.round(totalPaid);
  const roundedDue = Math.round(amountDue);

  if (roundedBalance <= 0) {
    return 'paid';
  }
  if (roundedPaid > 0 && roundedBalance > 0 && roundedDue > 0) {
    return 'partial';
  }
  if (roundedPaid > 0 && roundedBalance > 0) {
    return 'partial';
  }
  return 'unpaid';
}

/**
 * Tính số tiền đã giảm tại thời điểm đăng ký (chênh lệch giữa học phí áp dụng và số phải thu).
 */
export function computeDiscountAmount(
  appliedFee: number,
  amountDue: number
): number {
  if (!Number.isFinite(appliedFee) || !Number.isFinite(amountDue)) {
    return 0;
  }
  return Math.max(0, Math.round(appliedFee) - Math.round(amountDue));
}

/**
 * Tạo mã hiển thị ngắn gọn cho lượt đăng ký từ UUID (`DK-XXXXXXXX`).
 */
export function formatEnrollmentDisplayCode(id: string): string {
  const compact = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return compact ? `DK-${compact}` : id;
}

export function parseBalanceStatusFilter(
  raw: string | null | undefined
): BalanceStatusFilter | null {
  if (raw === null || raw === undefined) {
    return 'all';
  }
  const normalized = raw.trim();
  if (normalized === '') {
    return 'all';
  }
  if ((ALLOWED_BALANCE_STATUS_FILTERS as readonly string[]).includes(normalized)) {
    return normalized as BalanceStatusFilter;
  }
  return null;
}

export function parseBalanceSort(
  raw: string | null | undefined
): BalanceSortBy | null {
  if (raw === null || raw === undefined) {
    return 'balance_desc';
  }
  const normalized = raw.trim();
  if (normalized === '') {
    return 'balance_desc';
  }
  if ((ALLOWED_BALANCE_SORT_OPTIONS as readonly string[]).includes(normalized)) {
    return normalized as BalanceSortBy;
  }
  return null;
}

export function parseBalanceViewMode(
  raw: string | null | undefined
): BalanceViewMode | null {
  if (raw === null || raw === undefined) {
    return 'students';
  }
  const normalized = raw.trim();
  if (normalized === '') {
    return 'students';
  }
  if ((ALLOWED_BALANCE_VIEW_MODES as readonly string[]).includes(normalized)) {
    return normalized as BalanceViewMode;
  }
  return null;
}

export function matchesBalanceStatusFilter(
  status: BalancePaymentStatus,
  filter: BalanceStatusFilter
): boolean {
  if (filter === 'all') {
    return true;
  }
  if (filter === 'outstanding') {
    return status === 'unpaid' || status === 'partial';
  }
  return status === filter;
}

function normalizeEnrollmentBalanceRow(
  row: Record<string, unknown>,
  phoneMap: Map<string, string | null>
): BalanceEnrollmentItem {
  const enrollmentId = String(row.enrollment_id ?? '');
  const studentId = String(row.student_id ?? '');
  const appliedFee = Math.round(toFiniteNumber(row.applied_fee));
  const discountPercent = toFiniteNumber(row.discount_percent);
  const amountDue = Math.round(toFiniteNumber(row.amount_due));
  const totalPaid = Math.round(toFiniteNumber(row.total_paid));
  const rawBalance =
    row.balance !== undefined && row.balance !== null
      ? toFiniteNumber(row.balance)
      : amountDue - totalPaid;
  const balance = Math.round(rawBalance);

  return {
    enrollment_id: enrollmentId,
    student_id: studentId,
    student_code: String(row.student_code ?? ''),
    student_name: String(row.student_name ?? ''),
    student_phone: phoneMap.get(studentId) ?? null,
    class_id: String(row.class_id ?? ''),
    class_code: String(row.class_code ?? ''),
    course_name: String(row.course_name ?? ''),
    applied_fee: appliedFee,
    discount_percent: discountPercent,
    discount_amount: computeDiscountAmount(appliedFee, amountDue),
    amount_due: amountDue,
    total_paid: totalPaid,
    balance,
    payment_status: deriveBalancePaymentStatus(amountDue, totalPaid, balance),
    created_at: String(row.created_at ?? ''),
  };
}

function normalizeCashierStudentRow(
  row: Record<string, unknown>
): CashierStudent {
  return {
    id: String(row.id ?? ''),
    student_code: String(row.student_code ?? ''),
    full_name: String(row.full_name ?? ''),
    phone: typeof row.phone === 'string' ? row.phone : null,
  };
}

function compareIsoDesc(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a > b ? -1 : 1;
}

function matchesSearchQuery(item: BalanceEnrollmentItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return true;
  }

  const compactNeedle = needle.replace(/-/g, '');
  const displayCode = formatEnrollmentDisplayCode(item.enrollment_id).toLowerCase();
  const compactDisplayCode = displayCode.replace(/-/g, '');

  const fields = [
    item.student_code,
    item.student_name,
    item.student_phone ?? '',
    item.class_code,
    item.course_name,
    item.enrollment_id,
    displayCode,
    compactDisplayCode,
  ];

  return fields.some((field) => {
    const lower = field.toLowerCase();
    return lower.includes(needle) || lower.includes(compactNeedle);
  });
}

/**
 * Gộp các khoản công nợ theo học viên, tính tổng phải thu/đã thu/còn nợ và sắp xếp các đăng ký con.
 */
export function aggregateStudentBalances(
  items: readonly BalanceEnrollmentItem[]
): StudentBalanceSummary[] {
  const grouped = new Map<string, BalanceEnrollmentItem[]>();

  for (const item of items) {
    const list = grouped.get(item.student_id);
    if (list) {
      list.push(item);
    } else {
      grouped.set(item.student_id, [item]);
    }
  }

  const summaries: StudentBalanceSummary[] = [];

  for (const [, enrollments] of grouped) {
    const sortedEnrollments = [...enrollments].sort((a, b) => {
      if (b.balance !== a.balance) {
        return b.balance - a.balance;
      }
      return compareIsoDesc(a.created_at, b.created_at);
    });

    const first = sortedEnrollments[0];
    let totalAppliedFee = 0;
    let totalDiscountAmount = 0;
    let totalAmountDue = 0;
    let totalPaid = 0;
    let totalBalance = 0;
    let openCount = 0;
    let latestEnrollmentAt = first.created_at;

    for (const enr of sortedEnrollments) {
      totalAppliedFee += enr.applied_fee;
      totalDiscountAmount += enr.discount_amount;
      totalAmountDue += enr.amount_due;
      totalPaid += enr.total_paid;
      totalBalance += enr.balance;
      if (enr.balance > 0) {
        openCount += 1;
      }
      if (enr.created_at > latestEnrollmentAt) {
        latestEnrollmentAt = enr.created_at;
      }
    }

    summaries.push({
      student_id: first.student_id,
      student_code: first.student_code,
      student_name: first.student_name,
      student_phone: first.student_phone,
      enrollment_count: sortedEnrollments.length,
      open_enrollment_count: openCount,
      total_applied_fee: totalAppliedFee,
      total_discount_amount: totalDiscountAmount,
      total_amount_due: totalAmountDue,
      total_paid: totalPaid,
      total_balance: totalBalance,
      payment_status: deriveBalancePaymentStatus(
        totalAmountDue,
        totalPaid,
        totalBalance
      ),
      latest_enrollment_at: latestEnrollmentAt,
      enrollments: sortedEnrollments,
    });
  }

  return summaries;
}

/**
 * Cộng dồn số liệu tổng hợp toàn bộ tập kết quả công nợ đã lọc.
 */
export function computeBalanceSummary(
  items: readonly BalanceEnrollmentItem[],
  students: readonly StudentBalanceSummary[]
): BalanceAggregateSummary {
  let totalAppliedFee = 0;
  let totalDiscountAmount = 0;
  let totalAmountDue = 0;
  let totalPaid = 0;
  let totalBalance = 0;
  let openEnrollmentCount = 0;

  for (const item of items) {
    totalAppliedFee += item.applied_fee;
    totalDiscountAmount += item.discount_amount;
    totalAmountDue += item.amount_due;
    totalPaid += item.total_paid;
    totalBalance += item.balance;
    if (item.balance > 0) {
      openEnrollmentCount += 1;
    }
  }

  let unpaidStudentCount = 0;
  for (const stu of students) {
    if (stu.total_balance > 0) {
      unpaidStudentCount += 1;
    }
  }

  return {
    student_count: students.length,
    unpaid_student_count: unpaidStudentCount,
    enrollment_count: items.length,
    open_enrollment_count: openEnrollmentCount,
    total_applied_fee: totalAppliedFee,
    total_discount_amount: totalDiscountAmount,
    total_amount_due: totalAmountDue,
    total_paid: totalPaid,
    total_balance: totalBalance,
  };
}

function sortStudentSummaries(
  students: StudentBalanceSummary[],
  sort: BalanceSortBy
): StudentBalanceSummary[] {
  const copy = [...students];
  copy.sort((a, b) => {
    switch (sort) {
      case 'balance_asc':
        if (a.total_balance !== b.total_balance) {
          return a.total_balance - b.total_balance;
        }
        return a.student_name.localeCompare(b.student_name, 'vi');
      case 'newest': {
        const dateCmp = compareIsoDesc(
          a.latest_enrollment_at,
          b.latest_enrollment_at
        );
        if (dateCmp !== 0) {
          return dateCmp;
        }
        return b.total_balance - a.total_balance;
      }
      case 'name_asc': {
        const nameCmp = a.student_name.localeCompare(b.student_name, 'vi');
        if (nameCmp !== 0) {
          return nameCmp;
        }
        return b.total_balance - a.total_balance;
      }
      case 'balance_desc':
      default:
        if (b.total_balance !== a.total_balance) {
          return b.total_balance - a.total_balance;
        }
        return compareIsoDesc(a.latest_enrollment_at, b.latest_enrollment_at);
    }
  });
  return copy;
}

function sortEnrollmentItems(
  items: BalanceEnrollmentItem[],
  sort: BalanceSortBy
): BalanceEnrollmentItem[] {
  const copy = [...items];
  copy.sort((a, b) => {
    switch (sort) {
      case 'balance_asc':
        if (a.balance !== b.balance) {
          return a.balance - b.balance;
        }
        return a.student_name.localeCompare(b.student_name, 'vi');
      case 'newest': {
        const dateCmp = compareIsoDesc(a.created_at, b.created_at);
        if (dateCmp !== 0) {
          return dateCmp;
        }
        return b.balance - a.balance;
      }
      case 'name_asc': {
        const nameCmp = a.student_name.localeCompare(b.student_name, 'vi');
        if (nameCmp !== 0) {
          return nameCmp;
        }
        return b.balance - a.balance;
      }
      case 'balance_desc':
      default:
        if (b.balance !== a.balance) {
          return b.balance - a.balance;
        }
        return compareIsoDesc(a.created_at, b.created_at);
    }
  });
  return copy;
}

function buildClassFacets(
  rows: readonly Record<string, unknown>[]
): BalanceClassFacet[] {
  const map = new Map<string, BalanceClassFacet>();
  for (const row of rows) {
    const classId = String(row.class_id ?? '');
    if (!classId || map.has(classId)) {
      continue;
    }
    map.set(classId, {
      class_id: classId,
      class_code: String(row.class_code ?? ''),
      course_name: String(row.course_name ?? ''),
    });
  }
  return Array.from(map.values()).sort((a, b) =>
    a.class_code.localeCompare(b.class_code, 'vi')
  );
}

/**
 * Kiểm tra phiên đăng nhập và vai trò được phép tra cứu công nợ (chỉ `cashier` hoặc `advisor` đang hoạt động).
 */
export async function authorizeBalanceReader(
  supabase: SupabaseClient
): Promise<{ userId: string; role: BalanceReaderRole }> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new BalanceServiceError('UNAUTHORIZED');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    throw new BalanceServiceError('INTERNAL_ERROR');
  }

  if (
    !profile ||
    profile.is_active !== true ||
    (profile.role !== 'cashier' && profile.role !== 'advisor')
  ) {
    throw new BalanceServiceError(
      'FORBIDDEN',
      'Chỉ thu ngân hoặc nhân viên tư vấn đang hoạt động mới được tra cứu công nợ'
    );
  }

  return {
    userId: user.id,
    role: profile.role,
  };
}

/**
 * Tra cứu danh sách công nợ từ view `enrollment_balances` (kèm SĐT từ `cashier_students`).
 * Chỉ dùng phiên người dùng đã xác thực (không dùng quyền service_role bỏ qua RLS), không chạm bảng gốc `students`/`guardians`/`payments`.
 */
export async function listBalances(
  supabase: SupabaseClient,
  params: ListBalancesParams
): Promise<ListBalancesResult> {
  const reader = await authorizeBalanceReader(supabase);

  const page = Math.max(1, Math.floor(params.page || 1));
  const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize || 20)));
  const view: BalanceViewMode = params.view ?? 'students';
  const statusFilter: BalanceStatusFilter = params.status ?? 'all';
  const sort: BalanceSortBy = params.sort ?? 'balance_desc';
  const trimmedStudentId = params.studentId?.trim() || '';
  const trimmedClassId = params.classId?.trim() || '';
  const searchQuery = params.search?.trim() || '';

  if (trimmedStudentId && !isValidUuid(trimmedStudentId)) {
    throw new BalanceServiceError(
      'VALIDATION_ERROR',
      'Mã học viên không hợp lệ',
      'student_id'
    );
  }

  if (trimmedClassId && !isValidUuid(trimmedClassId)) {
    throw new BalanceServiceError(
      'VALIDATION_ERROR',
      'Mã lớp học không hợp lệ',
      'class_id'
    );
  }

  let balanceQuery = supabase
    .from('enrollment_balances')
    .select(BALANCE_COLUMNS);

  if (trimmedStudentId) {
    balanceQuery = balanceQuery.eq('student_id', trimmedStudentId);
  }

  const [balancesRes, studentInfoRes] = await Promise.all([
    balanceQuery.order('created_at', { ascending: false }),
    trimmedStudentId
      ? supabase
          .from('cashier_students')
          .select(CASHIER_STUDENT_COLUMNS)
          .eq('id', trimmedStudentId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (balancesRes.error) {
    throw new BalanceServiceError('INTERNAL_ERROR');
  }

  const rawRows = (balancesRes.data ?? []) as Array<Record<string, unknown>>;
  const facets = { classes: buildClassFacets(rawRows) };

  let studentInfo: CashierStudent | null = null;
  if (trimmedStudentId) {
    if (studentInfoRes.error) {
      throw new BalanceServiceError('INTERNAL_ERROR');
    }
    if (studentInfoRes.data) {
      studentInfo = normalizeCashierStudentRow(
        studentInfoRes.data as Record<string, unknown>
      );
    }
  }

  const phoneMap = new Map<string, string | null>();
  if (studentInfo) {
    phoneMap.set(studentInfo.id, studentInfo.phone);
  }

  const missingPhoneStudentIds = Array.from(
    new Set(
      rawRows
        .map((row) => String(row.student_id ?? ''))
        .filter((id) => Boolean(id) && !phoneMap.has(id))
    )
  );

  if (missingPhoneStudentIds.length > 0) {
    const { data: studentRows, error: studentsError } = await supabase
      .from('cashier_students')
      .select(CASHIER_STUDENT_COLUMNS)
      .in('id', missingPhoneStudentIds);

    if (studentsError) {
      throw new BalanceServiceError('INTERNAL_ERROR');
    }

    for (const row of (studentRows ?? []) as Array<Record<string, unknown>>) {
      const normalized = normalizeCashierStudentRow(row);
      phoneMap.set(normalized.id, normalized.phone);
    }
  }

  let normalizedItems = rawRows.map((row) =>
    normalizeEnrollmentBalanceRow(row, phoneMap)
  );

  if (trimmedClassId) {
    normalizedItems = normalizedItems.filter(
      (item) => item.class_id === trimmedClassId
    );
  }

  if (searchQuery) {
    normalizedItems = normalizedItems.filter((item) =>
      matchesSearchQuery(item, searchQuery)
    );
  }

  if (view === 'students') {
    const groupedAll = aggregateStudentBalances(normalizedItems);
    const filteredStudents = sortStudentSummaries(
      groupedAll.filter((stu) =>
        matchesBalanceStatusFilter(stu.payment_status, statusFilter)
      ),
      sort
    );
    const matchedStudentIds = new Set(
      filteredStudents.map((stu) => stu.student_id)
    );
    const itemsForSummary = normalizedItems.filter((item) =>
      matchedStudentIds.has(item.student_id)
    );
    const summary = computeBalanceSummary(itemsForSummary, filteredStudents);

    const total = filteredStudents.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const start = (page - 1) * pageSize;
    const pagedStudents = filteredStudents.slice(start, start + pageSize);
    const pagedItems = pagedStudents.flatMap((stu) => stu.enrollments);

    return {
      view,
      role: reader.role,
      items: pagedItems,
      students: pagedStudents,
      student_info: studentInfo,
      summary,
      facets,
      pagination: { page, pageSize, total, totalPages },
    };
  }

  const filteredItems = sortEnrollmentItems(
    normalizedItems.filter((item) =>
      matchesBalanceStatusFilter(item.payment_status, statusFilter)
    ),
    sort
  );
  const groupedFiltered = aggregateStudentBalances(filteredItems);
  const summary = computeBalanceSummary(filteredItems, groupedFiltered);

  const total = filteredItems.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  const pagedItems = filteredItems.slice(start, start + pageSize);

  return {
    view,
    role: reader.role,
    items: pagedItems,
    students: groupedFiltered,
    student_info: studentInfo,
    summary,
    facets,
    pagination: { page, pageSize, total, totalPages },
  };
}

/**
 * Lấy chi tiết công nợ của một lượt đăng ký.
 * - Thu ngân: kèm lịch sử phiếu thu đã lập (`payments`).
 * - Tư vấn: không truy vấn bảng `payments` và trả `payments: null` (AU04).
 */
export async function getEnrollmentBalanceById(
  supabase: SupabaseClient,
  enrollmentId: string
): Promise<BalanceEnrollmentDetail> {
  const reader = await authorizeBalanceReader(supabase);
  const trimmedId = enrollmentId.trim();

  if (!isValidUuid(trimmedId)) {
    throw new BalanceServiceError(
      'VALIDATION_ERROR',
      'Mã lượt đăng ký không hợp lệ',
      'id'
    );
  }

  const { data: balanceRow, error: balanceError } = await supabase
    .from('enrollment_balances')
    .select(BALANCE_COLUMNS)
    .eq('enrollment_id', trimmedId)
    .maybeSingle();

  if (balanceError) {
    throw new BalanceServiceError('INTERNAL_ERROR');
  }

  if (!balanceRow) {
    throw new BalanceServiceError(
      'NOT_FOUND',
      'Không tìm thấy thông tin công nợ của lượt đăng ký',
      'id'
    );
  }

  const rawBalance = balanceRow as Record<string, unknown>;
  const studentId = String(rawBalance.student_id ?? '');
  const phoneMap = new Map<string, string | null>();

  if (studentId) {
    const { data: studentRow, error: studentError } = await supabase
      .from('cashier_students')
      .select(CASHIER_STUDENT_COLUMNS)
      .eq('id', studentId)
      .maybeSingle();

    if (studentError) {
      throw new BalanceServiceError('INTERNAL_ERROR');
    }

    if (studentRow) {
      const normalizedStu = normalizeCashierStudentRow(
        studentRow as Record<string, unknown>
      );
      phoneMap.set(normalizedStu.id, normalizedStu.phone);
    }
  }

  const item = normalizeEnrollmentBalanceRow(rawBalance, phoneMap);

  if (reader.role !== 'cashier') {
    return {
      ...item,
      role: reader.role,
      payments: null,
    };
  }

  const { data: paymentRows, error: paymentsError } = await supabase
    .from('payments')
    .select(PAYMENT_HISTORY_COLUMNS)
    .eq('enrollment_id', trimmedId)
    .order('paid_at', { ascending: false })
    .order('created_at', { ascending: false });

  if (paymentsError) {
    throw new BalanceServiceError('INTERNAL_ERROR');
  }

  const payments: BalancePaymentHistoryItem[] = [];
  for (const row of (paymentRows ?? []) as Array<Record<string, unknown>>) {
    const method = row.method;
    if (
      typeof row.id !== 'string' ||
      !isPaymentMethodValue(method) ||
      typeof row.paid_at !== 'string' ||
      typeof row.created_by !== 'string' ||
      typeof row.created_at !== 'string'
    ) {
      continue;
    }

    payments.push({
      id: row.id,
      amount: Math.round(toFiniteNumber(row.amount)),
      method,
      paid_at: row.paid_at,
      note: typeof row.note === 'string' ? row.note : null,
      created_by: row.created_by,
      created_at: row.created_at,
    });
  }

  return {
    ...item,
    role: reader.role,
    payments,
  };
}
