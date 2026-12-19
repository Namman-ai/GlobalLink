import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  formatDateTimeVi,
  formatDateVi,
  formatPaymentCode,
  formatVnd,
} from '@/components/payments/format';
import {
  classifyPaymentSubmitError,
  evaluatePaymentDraft,
  getEnrollmentPaymentStatus,
  parsePaymentAmountInput,
} from '@/components/payments/payment-flow';
import {
  calculateRemainingBalance,
  createPaymentWithChecks,
  getPaymentById,
  listPaymentsWithDetails,
  mapPaymentRpcError,
  parsePaymentDateFilter,
  parsePaymentMethodFilter,
  PaymentServiceError,
  validateCreatePaymentPayload,
} from '@/services/payments.service';
import type {
  CashierStudent,
  Enrollment,
  EnrollmentBalance,
  Payment,
  PaymentMethod,
  Profile,
} from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const IDS = {
  cashier: '11111111-1111-4111-8111-111111111101',
  cashier2: '11111111-1111-4111-8111-111111111102',
  cashierInactive: '11111111-1111-4111-8111-111111111103',
  advisor: '11111111-1111-4111-8111-111111111104',
  academic: '11111111-1111-4111-8111-111111111105',
  admin: '11111111-1111-4111-8111-111111111106',
  student1: '22222222-2222-4222-8222-222222222201',
  student2: '22222222-2222-4222-8222-222222222202',
  class1: '33333333-3333-4333-8333-333333333301',
  class2: '33333333-3333-4333-8333-333333333302',
  enrollment1: '44444444-4444-4444-8444-444444444401',
  enrollment2: '44444444-4444-4444-8444-444444444402',
  missingEnrollment: '44444444-4444-4444-8444-444444444499',
  missingPayment: '55555555-5555-4555-8555-555555555599',
};

interface MockState {
  profiles: Profile[];
  cashierStudents: CashierStudent[];
  enrollments: Enrollment[];
  payments: Payment[];
  queriedTables: string[];
  rpcCallCount: number;
  simulateMidTxFailure: boolean;
  failPostRpcBalanceLookup: boolean;
}

function createSeedState(): MockState {
  const now = '2026-12-18T08:00:00.000Z';
  return {
    queriedTables: [],
    rpcCallCount: 0,
    simulateMidTxFailure: false,
    failPostRpcBalanceLookup: false,
    profiles: [
      { id: IDS.cashier, full_name: 'Phạm Thu Ngân', role: 'cashier', is_active: true, created_at: now, updated_at: now },
      { id: IDS.cashier2, full_name: 'Ngô Thu Ngân 2', role: 'cashier', is_active: true, created_at: now, updated_at: now },
      { id: IDS.cashierInactive, full_name: 'Thu Ngân Khóa', role: 'cashier', is_active: false, created_at: now, updated_at: now },
      { id: IDS.advisor, full_name: 'Lê Tư Vấn', role: 'advisor', is_active: true, created_at: now, updated_at: now },
      { id: IDS.academic, full_name: 'Trần Học Vụ', role: 'academic', is_active: true, created_at: now, updated_at: now },
      { id: IDS.admin, full_name: 'Nguyễn Quản Trị', role: 'admin', is_active: true, created_at: now, updated_at: now },
    ],
    cashierStudents: [
      { id: IDS.student1, student_code: 'HV-2026-001', full_name: 'Nguyễn Văn An', phone: '0912345001' },
      { id: IDS.student2, student_code: 'HV-2026-002', full_name: 'Trần Thị Bình', phone: '0912345002' },
    ],
    enrollments: [
      {
        id: IDS.enrollment1,
        student_id: IDS.student1,
        class_id: IDS.class1,
        applied_fee: 6_000_000,
        discount_percent: 10,
        amount_due: 5_400_000,
        created_by: IDS.advisor,
        created_at: '2026-12-10T09:00:00.000Z',
      },
      {
        id: IDS.enrollment2,
        student_id: IDS.student2,
        class_id: IDS.class2,
        applied_fee: 3_800_000,
        discount_percent: 0,
        amount_due: 3_800_000,
        created_by: IDS.advisor,
        created_at: '2026-12-11T09:00:00.000Z',
      },
    ],
    payments: [],
  };
}

function buildBalancesView(state: MockState): EnrollmentBalance[] {
  return state.enrollments.map((enr) => {
    const stu = state.cashierStudents.find((s) => s.id === enr.student_id);
    const totalPaid = state.payments
      .filter((p) => p.enrollment_id === enr.id)
      .reduce((sum, p) => sum + p.amount, 0);
    return {
      enrollment_id: enr.id,
      student_id: enr.student_id,
      student_code: stu?.student_code ?? '',
      student_name: stu?.full_name ?? '',
      class_id: enr.class_id,
      class_code: enr.class_id === IDS.class1 ? 'IELTS-FND-K01' : 'COM-BEG-K01',
      course_name:
        enr.class_id === IDS.class1
          ? 'IELTS Foundation 5.0+'
          : 'Tiếng Anh Giao tiếp Cơ bản',
      applied_fee: enr.applied_fee,
      discount_percent: enr.discount_percent,
      amount_due: enr.amount_due,
      total_paid: totalPaid,
      balance: enr.amount_due - totalPaid,
      created_at: enr.created_at,
    };
  });
}

interface QueryResult<T> {
  data: T | null;
  error: { message: string; code: string; details?: string } | null;
}

function createMockSupabase(
  state: MockState,
  currentUserId: string | null
): SupabaseClient {
  const enrollmentLocks = new Map<string, Promise<void>>();
  let paymentSeq = 0;

  async function withEnrollmentRowLock<T>(
    enrollmentId: string,
    work: () => Promise<T>
  ): Promise<T> {
    const previous = enrollmentLocks.get(enrollmentId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    enrollmentLocks.set(
      enrollmentId,
      previous.then(() => current)
    );
    await previous;
    try {
      return await work();
    } finally {
      release();
    }
  }

  function makeTableBuilder(table: string) {
    state.queriedTables.push(table);
    const predicates: Array<(row: Record<string, unknown>) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];

    const getRows = (): Array<Record<string, unknown>> => {
      switch (table) {
        case 'profiles':
          return state.profiles as unknown as Array<Record<string, unknown>>;
        case 'cashier_students':
          return state.cashierStudents as unknown as Array<
            Record<string, unknown>
          >;
        case 'enrollment_balances':
          return buildBalancesView(state) as unknown as Array<
            Record<string, unknown>
          >;
        case 'payments':
          return state.payments as unknown as Array<Record<string, unknown>>;
        default:
          return [];
      }
    };

    const runQuery = (): QueryResult<Array<Record<string, unknown>>> => {
      if (table === 'enrollment_balances' && state.failPostRpcBalanceLookup) {
        return {
          data: null,
          error: { message: 'temporary read timeout', code: '57014' },
        };
      }

      let rows = getRows().filter((row) => predicates.every((fn) => fn(row)));
      if (orders.length > 0) {
        rows = [...rows].sort((a, b) => {
          for (const ord of orders) {
            const av = String(a[ord.col] ?? '');
            const bv = String(b[ord.col] ?? '');
            const cmp = av.localeCompare(bv);
            if (cmp !== 0) {
              return ord.ascending ? cmp : -cmp;
            }
          }
          return 0;
        });
      }
      return { data: rows, error: null };
    };

    const builder = {
      select() {
        return builder;
      },
      eq(col: string, val: unknown) {
        predicates.push((row) => row[col] === val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        predicates.push((row) => vals.includes(row[col]));
        return builder;
      },
      gte(col: string, val: string) {
        const target = Date.parse(val);
        predicates.push((row) => Date.parse(String(row[col] ?? '')) >= target);
        return builder;
      },
      lt(col: string, val: string) {
        const target = Date.parse(val);
        predicates.push((row) => Date.parse(String(row[col] ?? '')) < target);
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ col, ascending: opts?.ascending ?? true });
        return builder;
      },
      async maybeSingle(): Promise<QueryResult<Record<string, unknown>>> {
        const res = runQuery();
        if (res.error) {
          return { data: null, error: res.error };
        }
        return { data: res.data?.[0] ?? null, error: null };
      },
      then<TResult1 = QueryResult<Array<Record<string, unknown>>>, TResult2 = never>(
        onfulfilled?:
          | ((
              value: QueryResult<Array<Record<string, unknown>>>
            ) => TResult1 | PromiseLike<TResult1>)
          | null,
        onrejected?:
          | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
          | null
      ) {
        return Promise.resolve(runQuery()).then(onfulfilled, onrejected);
      },
    };

    return builder;
  }

  const client = {
    auth: {
      async getUser() {
        if (!currentUserId) {
          return { data: { user: null }, error: null };
        }
        return {
          data: {
            user: {
              id: currentUserId,
              email: `${currentUserId}@globallink.local`,
            },
          },
          error: null,
        };
      },
    },
    from(table: string) {
      return makeTableBuilder(table);
    },
    async rpc(
      fnName: string,
      args: {
        p_enrollment_id: string;
        p_amount: number;
        p_method: PaymentMethod;
        p_note: string | null;
      }
    ): Promise<QueryResult<Payment>> {
      state.rpcCallCount += 1;
      if (fnName !== 'create_payment') {
        return {
          data: null,
          error: { message: 'FUNCTION_NOT_FOUND', code: '42883' },
        };
      }

      if (!currentUserId) {
        return {
          data: null,
          error: {
            message: 'UNAUTHORIZED',
            code: 'P0001',
            details: 'AUTH_REQUIRED',
          },
        };
      }

      const profile = state.profiles.find((p) => p.id === currentUserId);
      if (!profile || !profile.is_active || profile.role !== 'cashier') {
        return {
          data: null,
          error: {
            message: 'FORBIDDEN',
            code: 'P0001',
            details: 'CASHIER_ROLE_REQUIRED',
          },
        };
      }

      if (
        typeof args.p_amount !== 'number' ||
        !Number.isInteger(args.p_amount) ||
        args.p_amount <= 0
      ) {
        return {
          data: null,
          error: {
            message: 'INVALID_AMOUNT',
            code: 'P0001',
            details: 'AMOUNT_MUST_BE_POSITIVE_INTEGER',
          },
        };
      }

      return withEnrollmentRowLock(args.p_enrollment_id, async () => {
        await Promise.resolve();

        const enrollment = state.enrollments.find(
          (e) => e.id === args.p_enrollment_id
        );
        if (!enrollment) {
          return {
            data: null,
            error: {
              message: 'NOT_FOUND',
              code: 'P0001',
              details: 'ENROLLMENT_NOT_FOUND',
            },
          };
        }

        const totalPaid = state.payments
          .filter((p) => p.enrollment_id === enrollment.id)
          .reduce((sum, p) => sum + p.amount, 0);
        const balance = enrollment.amount_due - totalPaid;

        if (balance <= 0 || args.p_amount > balance) {
          return {
            data: null,
            error: {
              message: 'AMOUNT_EXCEEDS_BALANCE',
              code: 'P0001',
              details: `CURRENT_BALANCE=${Math.max(0, balance)}`,
            },
          };
        }

        if (state.simulateMidTxFailure) {
          return {
            data: null,
            error: {
              message: 'simulated transaction rollback failure',
              code: 'XX000',
            },
          };
        }

        paymentSeq += 1;
        const paidAt = new Date(
          Date.UTC(2026, 11, 18, 8, paymentSeq, 0)
        ).toISOString();
        const payment: Payment = {
          id: `${String(paymentSeq).padStart(8, '0')}-9999-4999-8999-000000000001`,
          enrollment_id: enrollment.id,
          amount: args.p_amount,
          method: args.p_method,
          paid_at: paidAt,
          note: args.p_note,
          created_by: currentUserId,
          created_at: paidAt,
        };
        state.payments.push(payment);
        return { data: payment, error: null };
      });
    },
  };

  return client as unknown as SupabaseClient;
}

// ---------------------------------------------------------------------------
// 1. Kiểm tra hàm thuần, công thức công nợ & validators (BR11, SRS §2.5.2)
// ---------------------------------------------------------------------------

test('calculateRemainingBalance & formatPaymentCode: tính công nợ chính xác theo mục 2.5.2', () => {
  assert.equal(calculateRemainingBalance(5_400_000, 0), 5_400_000);
  assert.equal(calculateRemainingBalance(5_400_000, 2_000_000), 3_400_000);
  assert.equal(calculateRemainingBalance(5_400_000, 5_400_000), 0);

  assert.throws(
    () => calculateRemainingBalance(-1, 0),
    (err: unknown) => err instanceof PaymentServiceError
  );
  assert.throws(
    () => calculateRemainingBalance(5_400_000, -100),
    (err: unknown) => err instanceof PaymentServiceError
  );

  assert.equal(
    formatPaymentCode('80000000-0000-4000-8000-000000000001'),
    'PT-80000000'
  );
});

test('validateCreatePaymentPayload & filter parsers: kiểm tra chặt đầu vào API', () => {
  const valid = validateCreatePaymentPayload({
    enrollment_id: IDS.enrollment1,
    amount: 700_000,
    method: 'cash',
    note: '  Thu đợt 1  ',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.data, {
      enrollmentId: IDS.enrollment1,
      amount: 700_000,
      method: 'cash',
      note: 'Thu đợt 1',
    });
  }

  for (const badAmount of [0, -500_000, 100.5, '700000', Number.NaN]) {
    const res = validateCreatePaymentPayload({
      enrollment_id: IDS.enrollment1,
      amount: badAmount,
      method: 'cash',
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, 'INVALID_AMOUNT');
      assert.equal(res.field, 'amount');
    }
  }

  const badMethod = validateCreatePaymentPayload({
    enrollment_id: IDS.enrollment1,
    amount: 500_000,
    method: 'card',
  });
  assert.equal(badMethod.ok, false);
  if (!badMethod.ok) {
    assert.equal(badMethod.code, 'VALIDATION_ERROR');
    assert.equal(badMethod.field, 'method');
  }

  const longNote = validateCreatePaymentPayload({
    enrollment_id: IDS.enrollment1,
    amount: 500_000,
    method: 'bank_transfer',
    note: 'a'.repeat(501),
  });
  assert.equal(longNote.ok, false);
  if (!longNote.ok) {
    assert.equal(longNote.field, 'note');
  }

  assert.equal(parsePaymentMethodFilter(null), 'all');
  assert.equal(parsePaymentMethodFilter('bank_transfer'), 'bank_transfer');
  assert.equal(parsePaymentMethodFilter('crypto'), null);

  assert.equal(parsePaymentDateFilter(null), 'all');
  assert.equal(parsePaymentDateFilter('2026-02-30'), null);
  assert.deepEqual(parsePaymentDateFilter('2026-12-18'), {
    date: '2026-12-18',
    startIso: '2026-12-18T00:00:00+07:00',
    endIso: '2026-12-19T00:00:00+07:00',
  });

  const exceeded = mapPaymentRpcError({
    message: 'AMOUNT_EXCEEDS_BALANCE',
    code: 'P0001',
    details: 'CURRENT_BALANCE=1500000',
  });
  assert.equal(exceeded.code, 'AMOUNT_EXCEEDS_BALANCE');
  assert.equal(exceeded.currentBalance, 1_500_000);
  assert.match(exceeded.overrideMessage ?? '', /1\.500\.000/);

  const zeroBalance = mapPaymentRpcError({
    message: 'AMOUNT_EXCEEDS_BALANCE',
    code: 'P0001',
    details: 'CURRENT_BALANCE=0',
  });
  assert.equal(zeroBalance.currentBalance, 0);
  assert.match(zeroBalance.overrideMessage ?? '', /đã thu đủ/i);
});

// ---------------------------------------------------------------------------
// 2. Logic client thuần (payment-flow.ts & format.ts)
// ---------------------------------------------------------------------------

test('payment-flow: parsePaymentAmountInput, evaluatePaymentDraft & classifyPaymentSubmitError', () => {
  assert.deepEqual(parsePaymentAmountInput('700000'), {
    ok: true,
    amount: 700_000,
  });
  assert.deepEqual(parsePaymentAmountInput('700.000'), {
    ok: true,
    amount: 700_000,
  });
  assert.deepEqual(parsePaymentAmountInput('1,500,000'), {
    ok: true,
    amount: 1_500_000,
  });

  for (const [raw, reason] of [
    ['', 'empty'],
    ['0', 'non_positive'],
    ['-200000', 'non_positive'],
    ['700k', 'not_a_number'],
    ['100.5', 'non_integer'],
  ] as const) {
    const res = parsePaymentAmountInput(raw);
    assert.equal(res.ok, false, `Expected failure for "${raw}"`);
    if (!res.ok) {
      assert.equal(res.reason, reason);
    }
  }

  const partialDraft = evaluatePaymentDraft({
    rawAmount: '700.000',
    currentBalance: 2_700_000,
    method: 'cash',
    note: 'Thu đợt 1',
  });
  assert.equal(partialDraft.valid, true);
  if (partialDraft.valid) {
    assert.equal(partialDraft.projectedBalance, 2_000_000);
    assert.equal(partialDraft.isFullSettlement, false);
  }

  const fullDraft = evaluatePaymentDraft({
    rawAmount: '2000000',
    currentBalance: 2_000_000,
    method: 'bank_transfer',
    note: '',
  });
  assert.equal(fullDraft.valid, true);
  if (fullDraft.valid) {
    assert.equal(fullDraft.projectedBalance, 0);
    assert.equal(fullDraft.isFullSettlement, true);
  }

  const overDraft = evaluatePaymentDraft({
    rawAmount: '2100000',
    currentBalance: 2_000_000,
    method: 'cash',
    note: '',
  });
  assert.equal(overDraft.valid, false);
  if (!overDraft.valid) {
    assert.equal(overDraft.reason, 'exceeds_balance');
  }

  const zeroDraft = evaluatePaymentDraft({
    rawAmount: '100000',
    currentBalance: 0,
    method: 'cash',
    note: '',
  });
  assert.equal(zeroDraft.valid, false);
  if (!zeroDraft.valid) {
    assert.equal(zeroDraft.reason, 'already_paid');
  }

  assert.equal(
    classifyPaymentSubmitError({ code: 'AMOUNT_EXCEEDS_BALANCE', status: 409 }),
    'balance_changed_or_exceeded'
  );
  assert.equal(
    classifyPaymentSubmitError({ status: 503 }),
    'uncertain_reconcile'
  );
  assert.equal(
    classifyPaymentSubmitError({ isNetworkOrTimeout: true }),
    'uncertain_reconcile'
  );

  assert.equal(getEnrollmentPaymentStatus(2_700_000, 0, 2_700_000).label, 'Chưa thu');
  assert.equal(
    getEnrollmentPaymentStatus(2_700_000, 700_000, 2_000_000).label,
    'Thu một phần'
  );
  assert.equal(
    getEnrollmentPaymentStatus(2_700_000, 2_700_000, 0).label,
    'Đã thu đủ'
  );

  assert.equal(formatVnd(700_000), '700.000 đ');
  assert.equal(formatDateVi('2026-12-18'), '18/12/2026');
  assert.match(formatDateTimeVi('2026-12-18T08:00:00.000Z'), /18\/12\/2026/);
});

// ---------------------------------------------------------------------------
// 3. Kịch bản nghiệp vụ TC16–TC18, PM01–PM07, AU04, AU08
// ---------------------------------------------------------------------------

test('TC16 & PM01: Thu nhiều lần hợp lệ cập nhật đúng công nợ và tính balance_after_payment', async () => {
  const state = createSeedState();
  const cashierClient = createMockSupabase(state, IDS.cashier);

  // Lần 1: Phải thu 5.400.000 -> thu 2.000.000 -> còn 3.400.000
  const p1 = await createPaymentWithChecks(cashierClient, {
    enrollmentId: IDS.enrollment1,
    amount: 2_000_000,
    method: 'cash',
    note: 'Thu đợt 1',
  });
  assert.equal(p1.amount, 2_000_000);
  assert.equal(p1.total_paid, 2_000_000);
  assert.equal(p1.balance, 3_400_000);
  assert.equal(p1.student_code, 'HV-2026-001');
  assert.equal(p1.created_by_name, 'Phạm Thu Ngân');

  // Lần 2: Thu tiếp 3.400.000 -> tất toán về 0
  const p2 = await createPaymentWithChecks(cashierClient, {
    enrollmentId: IDS.enrollment1,
    amount: 3_400_000,
    method: 'bank_transfer',
    note: 'Thu đợt 2 tất toán',
  });
  assert.equal(p2.amount, 3_400_000);
  assert.equal(p2.total_paid, 5_400_000);
  assert.equal(p2.balance, 0);

  // Không bao giờ truy vấn bảng gốc students (NFR03)
  assert.equal(state.queriedTables.includes('students'), false);

  const detail1 = await getPaymentById(cashierClient, p1.id);
  assert.equal(detail1.balance_after_payment, 3_400_000);
  assert.equal(detail1.enrollment_balance, 0);

  const detail2 = await getPaymentById(cashierClient, p2.id);
  assert.equal(detail2.balance_after_payment, 0);

  const list = await listPaymentsWithDetails(cashierClient, {
    page: 1,
    pageSize: 10,
    search: formatPaymentCode(p1.id),
  });
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].id, p1.id);
  assert.equal(list.summary.total_amount, 2_000_000);
  assert.equal(list.summary.cash_amount, 2_000_000);

  const bankList = await listPaymentsWithDetails(cashierClient, {
    page: 1,
    pageSize: 10,
    method: 'bank_transfer',
    date: '2026-12-18',
  });
  assert.equal(bankList.items.length, 1);
  assert.equal(bankList.items[0].id, p2.id);
  assert.equal(bankList.summary.bank_transfer_amount, 3_400_000);
});

test('TC17 & PM02/PM03/UC08 A1–A3: Từ chối số tiền <= 0, vượt số còn nợ và đăng ký đã thu đủ', async () => {
  const state = createSeedState();
  const cashierClient = createMockSupabase(state, IDS.cashier);

  await assert.rejects(
    () =>
      createPaymentWithChecks(cashierClient, {
        enrollmentId: IDS.enrollment1,
        amount: 0,
        method: 'cash',
        note: null,
      }),
    (err: unknown) =>
      err instanceof PaymentServiceError && err.code === 'INVALID_AMOUNT'
  );

  await assert.rejects(
    () =>
      createPaymentWithChecks(cashierClient, {
        enrollmentId: IDS.enrollment1,
        amount: -500_000,
        method: 'cash',
        note: null,
      }),
    (err: unknown) =>
      err instanceof PaymentServiceError && err.code === 'INVALID_AMOUNT'
  );

  await assert.rejects(
    () =>
      createPaymentWithChecks(cashierClient, {
        enrollmentId: IDS.enrollment1,
        amount: 5_500_000,
        method: 'cash',
        note: null,
      }),
    (err: unknown) =>
      err instanceof PaymentServiceError &&
      err.code === 'AMOUNT_EXCEEDS_BALANCE' &&
      err.currentBalance === 5_400_000
  );

  // Thu đủ 5.400.000 rồi thử thu thêm 100.000 (A3) -> từ chối
  await createPaymentWithChecks(cashierClient, {
    enrollmentId: IDS.enrollment1,
    amount: 5_400_000,
    method: 'cash',
    note: null,
  });

  await assert.rejects(
    () =>
      createPaymentWithChecks(cashierClient, {
        enrollmentId: IDS.enrollment1,
        amount: 100_000,
        method: 'cash',
        note: null,
      }),
    (err: unknown) =>
      err instanceof PaymentServiceError &&
      err.code === 'AMOUNT_EXCEEDS_BALANCE' &&
      err.currentBalance === 0
  );

  assert.equal(state.payments.length, 1);
});

test('TC18 & BR13: Lỗi giữa chừng trong giao dịch rollback hoàn toàn; lỗi làm giàu sau commit không làm hỏng response', async () => {
  const state = createSeedState();
  const cashierClient = createMockSupabase(state, IDS.cashier);

  state.simulateMidTxFailure = true;
  await assert.rejects(
    () =>
      createPaymentWithChecks(cashierClient, {
        enrollmentId: IDS.enrollment1,
        amount: 1_000_000,
        method: 'cash',
        note: null,
      }),
    (err: unknown) =>
      err instanceof PaymentServiceError && err.code === 'INTERNAL_ERROR'
  );
  assert.equal(state.payments.length, 0);

  // Sau khi hết lỗi DB, nếu bước đọc làm giàu sau commit lỗi thì vẫn trả về bản ghi đã commit
  state.simulateMidTxFailure = false;
  state.failPostRpcBalanceLookup = true;
  const committed = await createPaymentWithChecks(cashierClient, {
    enrollmentId: IDS.enrollment1,
    amount: 1_000_000,
    method: 'bank_transfer',
    note: 'Đợt 1',
  });
  assert.equal(committed.amount, 1_000_000);
  assert.equal(committed.balance, null);
  assert.equal(state.payments.length, 1);
});

test('PM04, PM07 & UC08 E3: Hai yêu cầu thu đồng thời trên cùng đăng ký không làm tổng thu vượt số phải thu', async () => {
  const state = createSeedState();
  const cashier1 = createMockSupabase(state, IDS.cashier);
  const cashier2 = createMockSupabase(state, IDS.cashier2);

  // Thu trước 3.400.000 -> còn nợ 2.000.000
  await createPaymentWithChecks(cashier1, {
    enrollmentId: IDS.enrollment1,
    amount: 3_400_000,
    method: 'cash',
    note: null,
  });

  // Hai yêu cầu đồng thời mỗi yêu cầu thu 1.500.000 (tổng 3.000.000 > 2.000.000)
  const outcomes = await Promise.allSettled([
    createPaymentWithChecks(cashier1, {
      enrollmentId: IDS.enrollment1,
      amount: 1_500_000,
      method: 'cash',
      note: 'Thu đồng thời 1',
    }),
    createPaymentWithChecks(cashier2, {
      enrollmentId: IDS.enrollment1,
      amount: 1_500_000,
      method: 'bank_transfer',
      note: 'Thu đồng thời 2',
    }),
  ]);

  const fulfilled = outcomes.filter((r) => r.status === 'fulfilled');
  const rejected = outcomes.filter((r) => r.status === 'rejected');

  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  if (rejected[0].status === 'rejected') {
    assert.ok(rejected[0].reason instanceof PaymentServiceError);
    assert.equal(rejected[0].reason.code, 'AMOUNT_EXCEEDS_BALANCE');
    assert.equal(rejected[0].reason.currentBalance, 500_000);
  }

  const totalCollected = state.payments
    .filter((p) => p.enrollment_id === IDS.enrollment1)
    .reduce((sum, p) => sum + p.amount, 0);
  assert.equal(totalCollected, 4_900_000);
  assert.ok(totalCollected <= 5_400_000);
});

test('PM05, AU04 & AU08: Chặn chưa đăng nhập, tài khoản khóa, Admin, Học vụ, Tư vấn trên mọi thao tác phiếu thu', async () => {
  const state = createSeedState();

  for (const userId of [
    null,
    IDS.cashierInactive,
    IDS.admin,
    IDS.academic,
    IDS.advisor,
  ]) {
    const client = createMockSupabase(state, userId);
    const expectedCode = userId === null ? 'UNAUTHORIZED' : 'FORBIDDEN';

    await assert.rejects(
      () =>
        createPaymentWithChecks(client, {
          enrollmentId: IDS.enrollment1,
          amount: 500_000,
          method: 'cash',
          note: null,
        }),
      (err: unknown) =>
        err instanceof PaymentServiceError && err.code === expectedCode
    );

    await assert.rejects(
      () => listPaymentsWithDetails(client, { page: 1, pageSize: 10 }),
      (err: unknown) =>
        err instanceof PaymentServiceError && err.code === expectedCode
    );

    await assert.rejects(
      () => getPaymentById(client, IDS.missingPayment),
      (err: unknown) =>
        err instanceof PaymentServiceError && err.code === expectedCode
    );
  }
});

// ---------------------------------------------------------------------------
// 4. Kiểm tra hợp đồng tĩnh migration, API routes và UI GL-41
// ---------------------------------------------------------------------------

test('GL-41 hợp đồng tĩnh: migration create_payment, API không có sửa/xóa, UI nối đầy đủ và giữ nguyên GL-42', () => {
  const migrationSql = fs.readFileSync(
    path.join(
      ROOT_DIR,
      'supabase/migrations/20261218110000_create_payment_rpc.sql'
    ),
    'utf8'
  );
  assert.match(migrationSql, /CREATE OR REPLACE FUNCTION public\.create_payment/);
  assert.match(migrationSql, /SECURITY DEFINER/);
  assert.match(migrationSql, /SET search_path = ''/);
  assert.match(migrationSql, /auth\.uid\(\)/);
  assert.match(migrationSql, /v_user_role IS DISTINCT FROM 'cashier'/);
  assert.match(migrationSql, /FROM public\.enrollments AS e[\s\S]*FOR UPDATE/);
  assert.match(migrationSql, /INVALID_AMOUNT/);
  assert.match(migrationSql, /AMOUNT_EXCEEDS_BALANCE/);
  assert.match(
    migrationSql,
    /REVOKE INSERT, UPDATE, DELETE, TRUNCATE[\s\S]*ON TABLE public\.payments[\s\S]*FROM anon, authenticated;/
  );
  assert.match(
    migrationSql,
    /GRANT EXECUTE[\s\S]*ON FUNCTION public\.create_payment[\s\S]*TO authenticated;/
  );

  // PM06 / BR12: API payments chỉ có GET/POST (route.ts) và GET ([id]/route.ts), không có PUT/PATCH/DELETE, không dùng admin client
  const paymentsRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/payments/route.ts'),
    'utf8'
  );
  assert.match(paymentsRoute, /authorizeApiRequest\(API_ROLE_MATRIX\.paymentsRead\)/);
  assert.match(paymentsRoute, /authorizeApiRequest\(API_ROLE_MATRIX\.paymentsWrite\)/);
  assert.doesNotMatch(paymentsRoute, /export async function (PUT|PATCH|DELETE)\b/);
  assert.doesNotMatch(paymentsRoute, /createAdminClient/);
  assert.doesNotMatch(paymentsRoute, /apiNotImplemented/);

  const paymentDetailRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/payments/[id]/route.ts'),
    'utf8'
  );
  assert.match(
    paymentDetailRoute,
    /authorizeApiRequest\(API_ROLE_MATRIX\.paymentsRead\)/
  );
  assert.doesNotMatch(
    paymentDetailRoute,
    /export async function (POST|PUT|PATCH|DELETE)\b/
  );
  assert.doesNotMatch(paymentDetailRoute, /createAdminClient/);

  // Service không dùng admin client và không chạm bảng gốc students
  const paymentsService = fs.readFileSync(
    path.join(ROOT_DIR, 'src/services/payments.service.ts'),
    'utf8'
  );
  assert.doesNotMatch(paymentsService, /createAdminClient/);
  assert.doesNotMatch(paymentsService, /\.from\('students'\)/);
  assert.match(paymentsService, /\.rpc\([\s\S]*'create_payment'/);

  // Giữ nguyên placeholder cho GL-42
  const balancesRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/balances/route.ts'),
    'utf8'
  );
  assert.match(balancesRoute, /apiNotImplemented\('GET \/api\/balances'\)/);

  // Trang /payments và /payments/new nối giao diện thật
  const paymentsPage = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/payments/page.tsx'),
    'utf8'
  );
  assert.match(paymentsPage, /PaymentsWorkspace/);

  const newPaymentPage = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/payments/new/page.tsx'),
    'utf8'
  );
  assert.match(newPaymentPage, /NewPaymentFlow/);
});
