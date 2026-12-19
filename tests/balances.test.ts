import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildEnrollmentBalancesCsv,
  buildStudentSummaryCsv,
  escapeCsvCell,
  formatEnrollmentCode,
  formatPaymentCode,
  formatVnd,
  formatVndDigits,
} from '@/components/balances/format';
import {
  aggregateStudentBalances,
  BalanceServiceError,
  computeBalanceSummary,
  computeDiscountAmount,
  deriveBalancePaymentStatus,
  formatEnrollmentDisplayCode,
  getEnrollmentBalanceById,
  listBalances,
  matchesBalanceStatusFilter,
  parseBalanceSort,
  parseBalanceStatusFilter,
  parseBalanceViewMode,
} from '@/services/balances.service';
import type {
  CashierStudent,
  EnrollmentBalance,
  Payment,
  Profile,
} from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const IDS = {
  cashier: '11111111-1111-4111-8111-111111111101',
  advisor: '11111111-1111-4111-8111-111111111102',
  academic: '11111111-1111-4111-8111-111111111103',
  admin: '11111111-1111-4111-8111-111111111104',
  inactiveCashier: '11111111-1111-4111-8111-111111111105',
  student1: '22222222-2222-4222-8222-222222222201',
  student2: '22222222-2222-4222-8222-222222222202',
  student3: '22222222-2222-4222-8222-222222222203',
  studentNoEnrollment: '22222222-2222-4222-8222-222222222204',
  class1: '33333333-3333-4333-8333-333333333301',
  class2: '33333333-3333-4333-8333-333333333302',
  class3: '33333333-3333-4333-8333-333333333303',
  enrollment1: 'aaaa1111-4444-4444-8444-444444444401',
  enrollment2: 'bbbb2222-4444-4444-8444-444444444402',
  enrollment3: 'cccc3333-4444-4444-8444-444444444403',
  enrollment4: 'dddd4444-4444-4444-8444-444444444404',
  missingEnrollment: '44444444-4444-4444-8444-444444444499',
  payment1: '55555555-5555-4555-8555-555555555501',
  payment2: '55555555-5555-4555-8555-555555555502',
  payment3: '55555555-5555-4555-8555-555555555503',
};

interface MockState {
  profiles: Profile[];
  cashierStudents: CashierStudent[];
  enrollments: Array<{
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
    created_at: string;
  }>;
  payments: Payment[];
  queriedTables: string[];
}

function createSeedState(): MockState {
  const now = '2026-12-19T08:00:00.000Z';
  return {
    queriedTables: [],
    profiles: [
      { id: IDS.cashier, full_name: 'Phạm Thu Ngân', role: 'cashier', is_active: true, created_at: now, updated_at: now },
      { id: IDS.advisor, full_name: 'Lê Tư Vấn', role: 'advisor', is_active: true, created_at: now, updated_at: now },
      { id: IDS.academic, full_name: 'Trần Học Vụ', role: 'academic', is_active: true, created_at: now, updated_at: now },
      { id: IDS.admin, full_name: 'Nguyễn Quản Trị', role: 'admin', is_active: true, created_at: now, updated_at: now },
      { id: IDS.inactiveCashier, full_name: 'Thu Ngân Khóa', role: 'cashier', is_active: false, created_at: now, updated_at: now },
    ],
    cashierStudents: [
      { id: IDS.student1, student_code: 'HV-2026-001', full_name: 'Đỗ Bảo Ngọc', phone: '0912345105' },
      { id: IDS.student2, student_code: 'HV-2026-002', full_name: 'Phan Minh Anh', phone: '0912345104' },
      { id: IDS.student3, student_code: 'HV-2026-003', full_name: 'An Văn Bình', phone: null },
      { id: IDS.studentNoEnrollment, student_code: 'HV-2026-004', full_name: 'Nguyễn Chưa Đăng Ký', phone: '0909999888' },
    ],
    enrollments: [
      {
        enrollment_id: IDS.enrollment1,
        student_id: IDS.student1,
        student_code: 'HV-2026-001',
        student_name: 'Đỗ Bảo Ngọc',
        class_id: IDS.class1,
        class_code: 'IELTS-F01',
        course_name: 'IELTS Foundation',
        applied_fee: 6_000_000,
        discount_percent: 10,
        amount_due: 5_400_000,
        created_at: '2026-12-10T09:00:00.000Z',
      },
      {
        enrollment_id: IDS.enrollment2,
        student_id: IDS.student1,
        student_code: 'HV-2026-001',
        student_name: 'Đỗ Bảo Ngọc',
        class_id: IDS.class2,
        class_code: 'COM-BEG-01',
        course_name: 'Giao tiếp cơ bản',
        applied_fee: 3_800_000,
        discount_percent: 0,
        amount_due: 3_800_000,
        created_at: '2026-12-12T09:00:00.000Z',
      },
      {
        enrollment_id: IDS.enrollment3,
        student_id: IDS.student2,
        student_code: 'HV-2026-002',
        student_name: 'Phan Minh Anh',
        class_id: IDS.class1,
        class_code: 'IELTS-F01',
        course_name: 'IELTS Foundation',
        applied_fee: 3_000_000,
        discount_percent: 10,
        amount_due: 2_700_000,
        created_at: '2026-12-14T09:00:00.000Z',
      },
      {
        enrollment_id: IDS.enrollment4,
        student_id: IDS.student3,
        student_code: 'HV-2026-003',
        student_name: 'An Văn Bình',
        class_id: IDS.class3,
        class_code: 'TOEIC-600',
        course_name: 'Luyện thi TOEIC 600+',
        applied_fee: 4_200_000,
        discount_percent: 0,
        amount_due: 4_200_000,
        created_at: '2026-12-11T09:00:00.000Z',
      },
    ],
    payments: [
      {
        id: IDS.payment1,
        enrollment_id: IDS.enrollment1,
        amount: 2_000_000,
        method: 'bank_transfer',
        paid_at: '2026-12-10T10:00:00.000Z',
        note: 'Đặt cọc đợt 1',
        created_by: IDS.cashier,
        created_at: '2026-12-10T10:00:00.000Z',
      },
      {
        id: IDS.payment2,
        enrollment_id: IDS.enrollment4,
        amount: 2_200_000,
        method: 'cash',
        paid_at: '2026-12-11T10:00:00.000Z',
        note: 'Thu đợt 1',
        created_by: IDS.cashier,
        created_at: '2026-12-11T10:00:00.000Z',
      },
      {
        id: IDS.payment3,
        enrollment_id: IDS.enrollment4,
        amount: 2_000_000,
        method: 'bank_transfer',
        paid_at: '2026-12-13T15:00:00.000Z',
        note: 'Tất toán',
        created_by: IDS.cashier,
        created_at: '2026-12-13T15:00:00.000Z',
      },
    ],
  };
}

function buildBalancesRows(state: MockState): EnrollmentBalance[] {
  return state.enrollments.map((enr) => {
    const totalPaid = state.payments
      .filter((p) => p.enrollment_id === enr.enrollment_id)
      .reduce((sum, p) => sum + p.amount, 0);

    return {
      enrollment_id: enr.enrollment_id,
      student_id: enr.student_id,
      student_code: enr.student_code,
      student_name: enr.student_name,
      class_id: enr.class_id,
      class_code: enr.class_code,
      course_name: enr.course_name,
      applied_fee: enr.applied_fee,
      discount_percent: enr.discount_percent,
      amount_due: enr.amount_due,
      total_paid: totalPaid,
      balance: enr.amount_due - totalPaid,
      created_at: enr.created_at,
    };
  });
}

function createMockSupabase(
  state: MockState,
  currentUserId: string | null
): SupabaseClient {
  function getRows(table: string): Array<Record<string, unknown>> {
    switch (table) {
      case 'profiles':
        return state.profiles as unknown as Array<Record<string, unknown>>;
      case 'cashier_students':
        return state.cashierStudents as unknown as Array<Record<string, unknown>>;
      case 'enrollment_balances':
        return buildBalancesRows(state) as unknown as Array<Record<string, unknown>>;
      case 'payments':
        return state.payments as unknown as Array<Record<string, unknown>>;
      default:
        throw new Error(`Không được phép truy vấn bảng ${table} trong GL-42`);
    }
  }

  return {
    auth: {
      getUser: async () => {
        if (!currentUserId) {
          return { data: { user: null }, error: { message: 'No session' } };
        }
        return { data: { user: { id: currentUserId } }, error: null };
      },
    },
    from(table: string) {
      state.queriedTables.push(table);
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const orders: Array<{ column: string; ascending: boolean }> = [];

      const run = () => {
        let rows = [...getRows(table)];
        for (const fn of filters) {
          rows = rows.filter(fn);
        }
        for (let i = orders.length - 1; i >= 0; i--) {
          const { column, ascending } = orders[i];
          rows.sort((a, b) => {
            const va = String(a[column] ?? '');
            const vb = String(b[column] ?? '');
            const cmp = va.localeCompare(vb);
            return ascending ? cmp : -cmp;
          });
        }
        return rows;
      };

      const builder = {
        select() {
          return builder;
        },
        eq(column: string, value: unknown) {
          filters.push((row) => row[column] === value);
          return builder;
        },
        in(column: string, values: unknown[]) {
          const set = new Set(values);
          filters.push((row) => set.has(row[column]));
          return builder;
        },
        order(column: string, options?: { ascending?: boolean }) {
          orders.push({ column, ascending: options?.ascending !== false });
          return builder;
        },
        maybeSingle: async () => {
          const rows = run();
          return { data: rows[0] ?? null, error: null };
        },
        then: (
          onFulfilled?: (val: { data: Array<Record<string, unknown>>; error: null }) => unknown,
          onRejected?: (err: unknown) => unknown
        ) => Promise.resolve({ data: run(), error: null }).then(onFulfilled, onRejected),
      };

      return builder;
    },
  } as unknown as SupabaseClient;
}

test('balances pure helpers: tính trạng thái, tiền giảm, parser và format CSV an toàn', () => {
  assert.equal(deriveBalancePaymentStatus(5_400_000, 0, 5_400_000), 'unpaid');
  assert.equal(deriveBalancePaymentStatus(5_400_000, 2_000_000, 3_400_000), 'partial');
  assert.equal(deriveBalancePaymentStatus(5_400_000, 5_400_000, 0), 'paid');
  assert.equal(deriveBalancePaymentStatus(0, 0, 0), 'paid');

  assert.equal(computeDiscountAmount(6_000_000, 5_400_000), 600_000);
  assert.equal(computeDiscountAmount(3_800_000, 3_800_000), 0);
  assert.equal(computeDiscountAmount(3_000_000, 3_500_000), 0);

  assert.equal(formatEnrollmentDisplayCode(IDS.enrollment1), 'DK-AAAA1111');
  assert.equal(formatEnrollmentCode(IDS.enrollment1), 'DK-AAAA1111');
  assert.equal(formatPaymentCode(IDS.payment1), 'PT-55555555');
  assert.equal(formatVnd(3_400_000), '3.400.000 đ');
  assert.equal(formatVndDigits(3_400_000), '3.400.000');

  assert.equal(parseBalanceStatusFilter(null), 'all');
  assert.equal(parseBalanceStatusFilter(''), 'all');
  assert.equal(parseBalanceStatusFilter('outstanding'), 'outstanding');
  assert.equal(parseBalanceStatusFilter('unpaid'), 'unpaid');
  assert.equal(parseBalanceStatusFilter('partial'), 'partial');
  assert.equal(parseBalanceStatusFilter('paid'), 'paid');
  assert.equal(parseBalanceStatusFilter('invalid'), null);

  assert.equal(parseBalanceSort(null), 'balance_desc');
  assert.equal(parseBalanceSort('balance_asc'), 'balance_asc');
  assert.equal(parseBalanceSort('newest'), 'newest');
  assert.equal(parseBalanceSort('name_asc'), 'name_asc');
  assert.equal(parseBalanceSort('random'), null);

  assert.equal(parseBalanceViewMode(null), 'students');
  assert.equal(parseBalanceViewMode('enrollments'), 'enrollments');
  assert.equal(parseBalanceViewMode('students'), 'students');
  assert.equal(parseBalanceViewMode('other'), null);

  assert.equal(matchesBalanceStatusFilter('unpaid', 'outstanding'), true);
  assert.equal(matchesBalanceStatusFilter('partial', 'outstanding'), true);
  assert.equal(matchesBalanceStatusFilter('paid', 'outstanding'), false);
  assert.equal(matchesBalanceStatusFilter('paid', 'paid'), true);

  // Chống CSV formula injection & RFC 4180 escaping
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+84901234567'), "'+84901234567");
  assert.equal(escapeCsvCell('-100'), "'-100");
  assert.equal(escapeCsvCell('@cmd'), "'@cmd");
  assert.equal(escapeCsvCell('Nguyễn, "An"'), '"Nguyễn, ""An"""');
});

test('listBalances: gộp theo học viên, tính summary, lọc search/lớp/trạng thái, sắp xếp & phân trang', async () => {
  const state = createSeedState();
  const client = createMockSupabase(state, IDS.cashier);

  // Mặc định view='students', sort='balance_desc'
  const res = await listBalances(client, { page: 1, pageSize: 10 });
  assert.equal(res.view, 'students');
  assert.equal(res.role, 'cashier');
  assert.equal(res.students.length, 3);
  assert.equal(res.students[0].student_id, IDS.student1);
  assert.equal(res.students[0].total_amount_due, 9_200_000);
  assert.equal(res.students[0].total_paid, 2_000_000);
  assert.equal(res.students[0].total_balance, 7_200_000);
  assert.equal(res.students[0].payment_status, 'partial');
  assert.equal(res.students[0].student_phone, '0912345105');

  assert.equal(res.students[1].student_id, IDS.student2);
  assert.equal(res.students[1].total_balance, 2_700_000);
  assert.equal(res.students[1].payment_status, 'unpaid');

  assert.equal(res.students[2].student_id, IDS.student3);
  assert.equal(res.students[2].total_balance, 0);
  assert.equal(res.students[2].payment_status, 'paid');

  assert.deepEqual(res.summary, {
    student_count: 3,
    unpaid_student_count: 2,
    enrollment_count: 4,
    open_enrollment_count: 3,
    total_applied_fee: 17_000_000,
    total_discount_amount: 900_000,
    total_amount_due: 16_100_000,
    total_paid: 6_200_000,
    total_balance: 9_900_000,
  });

  // Facets chỉ lấy từ enrollment_balances
  assert.equal(res.facets.classes.length, 3);
  assert.equal(res.facets.classes[0].class_code, 'COM-BEG-01');

  // Không chạm bảng gốc students, guardians, payments
  assert.equal(state.queriedTables.includes('students'), false);
  assert.equal(state.queriedTables.includes('guardians'), false);
  assert.equal(state.queriedTables.includes('payments'), false);

  // Lọc outstanding
  const outstandingRes = await listBalances(client, {
    page: 1,
    pageSize: 10,
    status: 'outstanding',
  });
  assert.equal(outstandingRes.students.length, 2);
  assert.equal(outstandingRes.summary.total_balance, 9_900_000);

  // Lọc view='enrollments' + tìm theo mã ngắn DK-BBBB2222
  const byCode = await listBalances(client, {
    page: 1,
    pageSize: 10,
    view: 'enrollments',
    search: 'dk-bbbb2222',
  });
  assert.equal(byCode.items.length, 1);
  assert.equal(byCode.items[0].enrollment_id, IDS.enrollment2);

  // Tìm theo số điện thoại
  const byPhone = await listBalances(client, {
    page: 1,
    pageSize: 10,
    search: '345104',
  });
  assert.equal(byPhone.students.length, 1);
  assert.equal(byPhone.students[0].student_id, IDS.student2);

  // Lọc theo lớp
  const byClass = await listBalances(client, {
    page: 1,
    pageSize: 10,
    view: 'enrollments',
    classId: IDS.class1,
  });
  assert.equal(byClass.items.length, 2);
  assert.equal(byClass.facets.classes.length, 3);

  // Sắp xếp theo tên A-Z & phân trang
  const pagedByName = await listBalances(client, {
    page: 1,
    pageSize: 2,
    sort: 'name_asc',
  });
  assert.equal(pagedByName.pagination.total, 3);
  assert.equal(pagedByName.pagination.totalPages, 2);
  assert.equal(pagedByName.students.length, 2);
  assert.equal(pagedByName.students[0].student_name, 'An Văn Bình');

  // Học viên chưa có đăng ký vẫn trả student_info (Figma 38:1768)
  const emptyStu = await listBalances(client, {
    page: 1,
    pageSize: 10,
    view: 'enrollments',
    studentId: IDS.studentNoEnrollment,
  });
  assert.equal(emptyStu.items.length, 0);
  assert.equal(emptyStu.student_info?.student_code, 'HV-2026-004');
  assert.equal(emptyStu.student_info?.full_name, 'Nguyễn Chưa Đăng Ký');

  // Xuất CSV chứa BOM UTF-8 & nội dung đúng
  const studentCsv = buildStudentSummaryCsv(res.students);
  assert.ok(studentCsv.startsWith('\uFEFF'));
  assert.match(studentCsv, /HV-2026-001/);
  const enrollCsv = buildEnrollmentBalancesCsv(byClass.items);
  assert.ok(enrollCsv.startsWith('\uFEFF'));
  assert.match(enrollCsv, /IELTS-F01/);
});

test('aggregateStudentBalances & computeBalanceSummary: sắp xếp khoản đăng ký con nợ cao trước', () => {
  const state = createSeedState();
  const rows = buildBalancesRows(state)
    .filter((r) => r.student_id === IDS.student1)
    .map((r) => ({
      ...r,
      discount_amount: computeDiscountAmount(r.applied_fee, r.amount_due),
      student_phone: '0912345105',
      payment_status: deriveBalancePaymentStatus(
        r.amount_due,
        r.total_paid,
        r.balance
      ),
    }));

  const grouped = aggregateStudentBalances(rows);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].enrollments[0].enrollment_id, IDS.enrollment2); // còn nợ 3.8tr > 3.4tr
  assert.equal(grouped[0].enrollments[1].enrollment_id, IDS.enrollment1);

  const summary = computeBalanceSummary(rows, grouped);
  assert.equal(summary.total_balance, 7_200_000);
});

test('getEnrollmentBalanceById: Thu ngân nhận đủ lịch sử phiếu thu; Tư vấn bị ẩn & không truy vấn payments (AU04)', async () => {
  const cashierState = createSeedState();
  const cashierClient = createMockSupabase(cashierState, IDS.cashier);
  const cashierDetail = await getEnrollmentBalanceById(
    cashierClient,
    IDS.enrollment4
  );

  assert.equal(cashierDetail.role, 'cashier');
  assert.equal(cashierDetail.balance, 0);
  assert.equal(cashierDetail.payment_status, 'paid');
  assert.equal(cashierDetail.payments?.length, 2);
  // Mới nhất trước
  assert.equal(cashierDetail.payments?.[0].id, IDS.payment3);
  assert.equal(cashierDetail.payments?.[1].id, IDS.payment2);
  assert.equal(cashierState.queriedTables.includes('payments'), true);

  // Tư vấn xem được công nợ nhưng TUYỆT ĐỐI không chạm bảng payments (AU04 / AU05)
  const advisorState = createSeedState();
  const advisorClient = createMockSupabase(advisorState, IDS.advisor);
  const advisorDetail = await getEnrollmentBalanceById(
    advisorClient,
    IDS.enrollment1
  );

  assert.equal(advisorDetail.role, 'advisor');
  assert.equal(advisorDetail.amount_due, 5_400_000);
  assert.equal(advisorDetail.total_paid, 2_000_000);
  assert.equal(advisorDetail.balance, 3_400_000);
  assert.equal(advisorDetail.payments, null);
  assert.equal(advisorState.queriedTables.includes('payments'), false);

  // Lỗi NOT_FOUND và VALIDATION_ERROR
  await assert.rejects(
    () => getEnrollmentBalanceById(cashierClient, IDS.missingEnrollment),
    (err: unknown) =>
      err instanceof BalanceServiceError && err.code === 'NOT_FOUND'
  );
  await assert.rejects(
    () => getEnrollmentBalanceById(cashierClient, 'not-a-uuid'),
    (err: unknown) =>
      err instanceof BalanceServiceError && err.code === 'VALIDATION_ERROR'
  );
});

test('FR10 / TC16: công nợ cập nhật ngay từ Chưa thu -> Thu một phần -> Đã thu đủ khi ghi thêm phiếu thu', async () => {
  const state = createSeedState();
  const client = createMockSupabase(state, IDS.cashier);

  const before = await getEnrollmentBalanceById(client, IDS.enrollment3);
  assert.equal(before.payment_status, 'unpaid');
  assert.equal(before.balance, 2_700_000);

  state.payments.push({
    id: '55555555-5555-4555-8555-555555555511',
    enrollment_id: IDS.enrollment3,
    amount: 700_000,
    method: 'cash',
    paid_at: '2026-12-19T09:00:00.000Z',
    note: 'Thu lần 1',
    created_by: IDS.cashier,
    created_at: '2026-12-19T09:00:00.000Z',
  });

  const afterFirst = await getEnrollmentBalanceById(client, IDS.enrollment3);
  assert.equal(afterFirst.payment_status, 'partial');
  assert.equal(afterFirst.total_paid, 700_000);
  assert.equal(afterFirst.balance, 2_000_000);
  assert.equal(afterFirst.payments?.length, 1);

  state.payments.push({
    id: '55555555-5555-4555-8555-555555555512',
    enrollment_id: IDS.enrollment3,
    amount: 2_000_000,
    method: 'bank_transfer',
    paid_at: '2026-12-19T10:00:00.000Z',
    note: 'Thu đủ',
    created_by: IDS.cashier,
    created_at: '2026-12-19T10:00:00.000Z',
  });

  const afterFull = await getEnrollmentBalanceById(client, IDS.enrollment3);
  assert.equal(afterFull.payment_status, 'paid');
  assert.equal(afterFull.total_paid, 2_700_000);
  assert.equal(afterFull.balance, 0);
  assert.equal(afterFull.payments?.length, 2);
});

test('FR10 / BR02 / AU05: chặn chưa đăng nhập, tài khoản khóa, Admin và Học vụ trên mọi thao tác công nợ', async () => {
  const state = createSeedState();

  const anonClient = createMockSupabase(state, null);
  await assert.rejects(
    () => listBalances(anonClient, { page: 1, pageSize: 10 }),
    (err: unknown) =>
      err instanceof BalanceServiceError && err.code === 'UNAUTHORIZED'
  );
  await assert.rejects(
    () => getEnrollmentBalanceById(anonClient, IDS.enrollment1),
    (err: unknown) =>
      err instanceof BalanceServiceError && err.code === 'UNAUTHORIZED'
  );

  for (const deniedUserId of [IDS.inactiveCashier, IDS.admin, IDS.academic]) {
    const client = createMockSupabase(state, deniedUserId);
    await assert.rejects(
      () => listBalances(client, { page: 1, pageSize: 10 }),
      (err: unknown) =>
        err instanceof BalanceServiceError && err.code === 'FORBIDDEN'
    );
    await assert.rejects(
      () => getEnrollmentBalanceById(client, IDS.enrollment1),
      (err: unknown) =>
        err instanceof BalanceServiceError && err.code === 'FORBIDDEN'
    );
  }
});

test('GL-42 hợp đồng tĩnh: API balances chỉ có GET, service sạch và page nối BalancesWorkspace', () => {
  const listRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/balances/route.ts'),
    'utf8'
  );
  assert.match(listRoute, /authorizeApiRequest\(API_ROLE_MATRIX\.balancesRead\)/);
  assert.doesNotMatch(listRoute, /export async function (POST|PUT|PATCH|DELETE)\b/);
  assert.doesNotMatch(listRoute, /createAdminClient/);
  assert.doesNotMatch(listRoute, /apiNotImplemented/);

  const detailRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/balances/[id]/route.ts'),
    'utf8'
  );
  assert.match(detailRoute, /authorizeApiRequest\(API_ROLE_MATRIX\.balancesRead\)/);
  assert.doesNotMatch(detailRoute, /export async function (POST|PUT|PATCH|DELETE)\b/);
  assert.doesNotMatch(detailRoute, /createAdminClient/);
  assert.doesNotMatch(detailRoute, /apiNotImplemented/);

  const service = fs.readFileSync(
    path.join(ROOT_DIR, 'src/services/balances.service.ts'),
    'utf8'
  );
  assert.doesNotMatch(service, /createAdminClient/);
  assert.doesNotMatch(service, /\.from\('students'\)/);
  assert.doesNotMatch(service, /\.from\('guardians'\)/);
  assert.match(service, /\.from\('enrollment_balances'\)/);
  assert.match(service, /\.from\('cashier_students'\)/);

  const page = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/balances/page.tsx'),
    'utf8'
  );
  assert.match(page, /BalancesWorkspace/);
});
