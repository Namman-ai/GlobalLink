import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  calculateFeePreview,
  classifySubmitError,
  evaluateEnrollmentEligibility,
} from '@/components/enrollments/enrollment-flow';
import {
  formatDateVi,
  formatEnrollmentCode,
  formatTodayVietnam,
  formatVnd,
} from '@/components/enrollments/format';
import {
  EnrollmentServiceError,
  getEnrollmentById,
  listEnrollmentsWithDetails,
} from '@/services/enrollments.service';
import type {
  ClassSeat,
  Course,
  Enrollment,
  EnrollmentBalance,
  Guardian,
  Profile,
  Program,
  Student,
} from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const IDS = {
  advisor: '11111111-1111-4111-8111-111111111101',
  academic: '11111111-1111-4111-8111-111111111102',
  cashier: '11111111-1111-4111-8111-111111111103',
  admin: '11111111-1111-4111-8111-111111111104',
  program1: '22222222-2222-4222-8222-222222222201',
  course1: '33333333-3333-4333-8333-333333333301',
  class1: '44444444-4444-4444-8444-444444444401',
  class2: '44444444-4444-4444-8444-444444444402',
  studentAdult: '55555555-5555-4555-8555-555555555501',
  studentMinor: '55555555-5555-4555-8555-555555555502',
  guardian1: '66666666-6666-4666-8666-666666666601',
  guardianInactive: '66666666-6666-4666-8666-666666666602',
  enrollment1: '77777777-7777-4777-8777-777777777701',
  enrollment2: '77777777-7777-4777-8777-777777777702',
  missingEnrollment: '77777777-7777-4777-8777-777777777799',
};

interface MockDbState {
  profiles: Profile[];
  programs: Program[];
  courses: Course[];
  classSeats: ClassSeat[];
  students: Student[];
  guardians: Guardian[];
  enrollments: Enrollment[];
  balances: EnrollmentBalance[];
  queriedTables: string[];
}

function createMockDbState(): MockDbState {
  const now = '2026-12-18T08:00:00.000Z';
  return {
    queriedTables: [],
    profiles: [
      { id: IDS.advisor, full_name: 'Nguyễn Tư Vấn', role: 'advisor', is_active: true, created_at: now, updated_at: now },
      { id: IDS.academic, full_name: 'Trần Học Vụ', role: 'academic', is_active: true, created_at: now, updated_at: now },
      { id: IDS.cashier, full_name: 'Lê Thu Ngân', role: 'cashier', is_active: true, created_at: now, updated_at: now },
      { id: IDS.admin, full_name: 'Phạm Quản Trị', role: 'admin', is_active: true, created_at: now, updated_at: now },
    ],
    programs: [
      { id: IDS.program1, name: 'IELTS Học Thuật', description: null, is_active: true, created_at: now, updated_at: now },
    ],
    courses: [
      {
        id: IDS.course1,
        program_id: IDS.program1,
        code: 'IELTS-F',
        name: 'IELTS Foundation',
        description: null,
        level: 'Beginner',
        duration_weeks: 12,
        list_price: 3_000_000,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    classSeats: [
      {
        class_id: IDS.class1,
        code: 'IELTS-F01',
        course_id: IDS.course1,
        teacher_id: '88888888-8888-4888-8888-888888888801',
        start_date: '2027-01-10',
        max_students: 20,
        schedule_text: 'T2, T4 lúc 18:00',
        status: 'enrolling',
        enrolled_count: 2,
        remaining_seats: 18,
      },
      {
        class_id: IDS.class2,
        code: 'IELTS-F02',
        course_id: IDS.course1,
        teacher_id: '88888888-8888-4888-8888-888888888801',
        start_date: '2026-11-01',
        max_students: 15,
        schedule_text: 'T3, T5 lúc 19:00',
        status: 'in_progress',
        enrolled_count: 15,
        remaining_seats: 0,
      },
    ],
    students: [
      {
        id: IDS.studentAdult,
        student_code: 'HV004',
        full_name: 'Phan Minh Anh',
        date_of_birth: '2008-12-14',
        phone: '0901234104',
        email: 'anh@example.com',
        created_by: IDS.advisor,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.studentMinor,
        student_code: 'HV005',
        full_name: 'Đỗ Bảo Ngọc',
        date_of_birth: '2014-06-22',
        phone: '0901234105',
        email: null,
        created_by: IDS.advisor,
        created_at: now,
        updated_at: now,
      },
    ],
    guardians: [
      {
        id: IDS.guardian1,
        student_id: IDS.studentMinor,
        full_name: 'Nguyễn Thảo Vy',
        relationship: 'Mẹ',
        phone: '0988777666',
        email: null,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.guardianInactive,
        student_id: IDS.studentMinor,
        full_name: 'Đỗ Văn Cũ',
        relationship: 'Cha',
        phone: '0988000000',
        email: null,
        is_active: false,
        created_at: now,
        updated_at: now,
      },
    ],
    enrollments: [
      {
        id: IDS.enrollment1,
        student_id: IDS.studentMinor,
        class_id: IDS.class1,
        applied_fee: 3_000_000,
        discount_percent: 10,
        amount_due: 2_700_000,
        created_by: IDS.advisor,
        created_at: '2026-12-18T09:00:00.000Z',
      },
      {
        id: IDS.enrollment2,
        student_id: IDS.studentAdult,
        class_id: IDS.class1,
        applied_fee: 3_000_000,
        discount_percent: 0,
        amount_due: 3_000_000,
        created_by: IDS.advisor,
        created_at: '2026-12-18T08:30:00.000Z',
      },
    ],
    balances: [
      {
        enrollment_id: IDS.enrollment1,
        student_id: IDS.studentMinor,
        student_code: 'HV005',
        student_name: 'Đỗ Bảo Ngọc',
        class_id: IDS.class1,
        class_code: 'IELTS-F01',
        course_name: 'IELTS Foundation',
        applied_fee: 3_000_000,
        discount_percent: 10,
        amount_due: 2_700_000,
        total_paid: 1_000_000,
        balance: 1_700_000,
        created_at: '2026-12-18T09:00:00.000Z',
      },
      {
        enrollment_id: IDS.enrollment2,
        student_id: IDS.studentAdult,
        student_code: 'HV004',
        student_name: 'Phan Minh Anh',
        class_id: IDS.class1,
        class_code: 'IELTS-F01',
        course_name: 'IELTS Foundation',
        applied_fee: 3_000_000,
        discount_percent: 0,
        amount_due: 3_000_000,
        total_paid: 3_000_000,
        balance: 0,
        created_at: '2026-12-18T08:30:00.000Z',
      },
    ],
  };
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(input.slice(start).trim());
  return parts.filter(Boolean);
}

function matchesOrClause(row: Record<string, unknown>, expr: string): boolean {
  const clauses = splitTopLevelCommas(expr);
  return clauses.some((clause) => {
    const ilikeMatch = /^([^.]+)\.ilike\.%(.*)%$/i.exec(clause);
    if (ilikeMatch) {
      const [, col, needle] = ilikeMatch;
      return String(row[col] ?? '')
        .toLowerCase()
        .includes(needle.toLowerCase());
    }
    const eqMatch = /^([^.]+)\.eq\.(.+)$/i.exec(clause);
    if (eqMatch) {
      const [, col, val] = eqMatch;
      return String(row[col] ?? '') === val;
    }
    const inMatch = /^([^.]+)\.in\.\((.+)\)$/i.exec(clause);
    if (inMatch) {
      const [, col, rawList] = inMatch;
      const set = new Set(rawList.split(',').map((s) => s.trim()));
      return set.has(String(row[col] ?? ''));
    }
    return false;
  });
}

function createMockSupabase(
  state: MockDbState,
  currentUserId: string | null
): SupabaseClient {
  function getTableRows(table: string): Array<Record<string, unknown>> {
    switch (table) {
      case 'profiles':
        return state.profiles as unknown as Array<Record<string, unknown>>;
      case 'programs':
        return state.programs as unknown as Array<Record<string, unknown>>;
      case 'courses':
        return state.courses as unknown as Array<Record<string, unknown>>;
      case 'classes':
        return state.classSeats.map((cs) => ({
          id: cs.class_id,
          code: cs.code,
          course_id: cs.course_id,
        }));
      case 'class_seats':
        return state.classSeats as unknown as Array<Record<string, unknown>>;
      case 'students':
        return state.students as unknown as Array<Record<string, unknown>>;
      case 'cashier_students':
        return state.students.map((s) => ({
          id: s.id,
          student_code: s.student_code,
          full_name: s.full_name,
          phone: s.phone,
        }));
      case 'guardians':
        return state.guardians as unknown as Array<Record<string, unknown>>;
      case 'enrollments':
        return state.enrollments as unknown as Array<Record<string, unknown>>;
      case 'enrollment_balances':
        return state.balances as unknown as Array<Record<string, unknown>>;
      default:
        return [];
    }
  }

  function makeBuilder(table: string) {
    state.queriedTables.push(table);
    const predicates: Array<(row: Record<string, unknown>) => boolean> = [];
    let orderCol: string | null = null;
    let orderAsc = true;
    let limitVal: number | null = null;
    let rangeBounds: [number, number] | null = null;
    let wantCount = false;

    const execute = () => {
      let rows = getTableRows(table).filter((row) =>
        predicates.every((fn) => fn(row))
      );
      const count = rows.length;
      if (orderCol) {
        const col = orderCol;
        rows = [...rows].sort((a, b) => {
          const av = String(a[col] ?? '');
          const bv = String(b[col] ?? '');
          return orderAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }
      if (rangeBounds) {
        rows = rows.slice(rangeBounds[0], rangeBounds[1] + 1);
      } else if (limitVal !== null) {
        rows = rows.slice(0, limitVal);
      }
      return {
        data: rows,
        error: null,
        count: wantCount ? count : null,
      };
    };

    const builder = {
      select(_cols?: string, opts?: { count?: 'exact' }) {
        if (opts?.count === 'exact') wantCount = true;
        return builder;
      },
      eq(col: string, val: unknown) {
        predicates.push((row) => row[col] === val);
        return builder;
      },
      in(col: string, values: unknown[]) {
        const set = new Set(values);
        predicates.push((row) => set.has(row[col]));
        return builder;
      },
      ilike(col: string, pattern: string) {
        const needle = pattern.replace(/^%|%$/g, '').toLowerCase();
        predicates.push((row) =>
          String(row[col] ?? '')
            .toLowerCase()
            .includes(needle)
        );
        return builder;
      },
      or(expr: string) {
        predicates.push((row) => matchesOrClause(row, expr));
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending ?? true;
        return builder;
      },
      limit(count: number) {
        limitVal = count;
        return builder;
      },
      range(from: number, to: number) {
        rangeBounds = [from, to];
        return Promise.resolve(execute());
      },
      async maybeSingle() {
        const res = execute();
        return { data: res.data[0] ?? null, error: null };
      },
      then(
        onFulfilled: (val: ReturnType<typeof execute>) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) {
        return Promise.resolve(execute()).then(onFulfilled, onRejected);
      },
    };

    return builder;
  }

  return {
    auth: {
      async getUser() {
        if (!currentUserId) {
          return { data: { user: null }, error: null };
        }
        return {
          data: {
            user: { id: currentUserId, email: `${currentUserId}@globallink.local` },
          },
          error: null,
        };
      },
    },
    from(table: string) {
      return makeBuilder(table);
    },
  } as unknown as SupabaseClient;
}

// ---------------------------------------------------------------------------
// 1. Service listEnrollmentsWithDetails & getEnrollmentById theo ma trận quyền
// ---------------------------------------------------------------------------

test('listEnrollmentsWithDetails: Tư vấn nhận đủ chi tiết, công nợ & hỗ trợ tìm kiếm', async () => {
  const state = createMockDbState();
  const client = createMockSupabase(state, IDS.advisor);

  const res = await listEnrollmentsWithDetails(client, {
    page: 1,
    pageSize: 10,
    referenceDate: new Date('2026-12-18T10:00:00.000Z'),
  });

  assert.equal(res.pagination.total, 2);
  assert.equal(res.items[0].id, IDS.enrollment1);
  assert.equal(res.items[0].student_code, 'HV005');
  assert.equal(res.items[0].student_age, 12);
  assert.equal(res.items[0].class_code, 'IELTS-F01');
  assert.equal(res.items[0].discount_amount, 300_000);
  assert.equal(res.items[0].total_paid, 1_000_000);
  assert.equal(res.items[0].balance, 1_700_000);

  const searchRes = await listEnrollmentsWithDetails(client, {
    page: 1,
    pageSize: 10,
    search: 'Minh Anh',
    referenceDate: new Date('2026-12-18T10:00:00.000Z'),
  });
  assert.equal(searchRes.items.length, 1);
  assert.equal(searchRes.items[0].student_code, 'HV004');
});

test('listEnrollmentsWithDetails & getEnrollmentById: Học vụ không đọc enrollment_balances', async () => {
  const state = createMockDbState();
  const client = createMockSupabase(state, IDS.academic);

  const list = await listEnrollmentsWithDetails(client, {
    page: 1,
    pageSize: 10,
    referenceDate: new Date('2026-12-18T10:00:00.000Z'),
  });
  assert.equal(list.items.length, 2);
  assert.equal(list.items[0].total_paid, null);
  assert.equal(list.items[0].balance, null);
  assert.equal(state.queriedTables.includes('enrollment_balances'), false);

  state.queriedTables.length = 0;
  const detail = await getEnrollmentById(
    client,
    IDS.enrollment1,
    new Date('2026-12-18T10:00:00.000Z')
  );
  assert.equal(detail.program_name, 'IELTS Học Thuật');
  assert.equal(detail.active_guardians?.length, 1);
  assert.equal(detail.active_guardians?.[0].full_name, 'Nguyễn Thảo Vy');
  assert.equal(detail.total_paid, null);
  assert.equal(detail.balance, null);
  assert.equal(state.queriedTables.includes('enrollment_balances'), false);
});

test('listEnrollmentsWithDetails & getEnrollmentById: Thu ngân chỉ đọc enrollment_balances & cashier_students (NFR03)', async () => {
  const state = createMockDbState();
  const client = createMockSupabase(state, IDS.cashier);

  const list = await listEnrollmentsWithDetails(client, {
    page: 1,
    pageSize: 10,
    search: 'Bảo Ngọc',
  });
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].student_code, 'HV005');
  assert.equal(list.items[0].student_phone, '0901234105');
  assert.equal(list.items[0].student_date_of_birth, null);
  assert.equal(list.items[0].student_age, null);
  assert.equal(list.items[0].class_status, null);
  assert.equal(list.items[0].total_paid, 1_000_000);
  assert.equal(list.items[0].balance, 1_700_000);

  for (const forbiddenTable of [
    'students',
    'guardians',
    'classes',
    'courses',
    'class_seats',
  ]) {
    assert.equal(
      state.queriedTables.includes(forbiddenTable),
      false,
      `Thu ngân không được phép truy vấn ${forbiddenTable}`
    );
  }

  state.queriedTables.length = 0;
  const detail = await getEnrollmentById(client, IDS.enrollment1);
  assert.equal(detail.student_phone, '0901234105');
  assert.equal(detail.active_guardians, null);
  assert.equal(detail.student_date_of_birth, null);
  for (const forbiddenTable of [
    'students',
    'guardians',
    'classes',
    'courses',
    'class_seats',
  ]) {
    assert.equal(
      state.queriedTables.includes(forbiddenTable),
      false,
      `Thu ngân không được phép truy vấn ${forbiddenTable} ở chi tiết`
    );
  }
});

test('getEnrollmentById & listEnrollmentsWithDetails: chặn Admin, chưa đăng nhập và trả NOT_FOUND / VALIDATION_ERROR', async () => {
  const state = createMockDbState();

  await assert.rejects(
    () =>
      listEnrollmentsWithDetails(createMockSupabase(state, IDS.admin), {
        page: 1,
        pageSize: 10,
      }),
    (err: unknown) =>
      err instanceof EnrollmentServiceError && err.code === 'FORBIDDEN'
  );

  await assert.rejects(
    () =>
      getEnrollmentById(createMockSupabase(state, null), IDS.enrollment1),
    (err: unknown) =>
      err instanceof EnrollmentServiceError && err.code === 'UNAUTHORIZED'
  );

  await assert.rejects(
    () =>
      getEnrollmentById(
        createMockSupabase(state, IDS.advisor),
        'invalid-uuid'
      ),
    (err: unknown) =>
      err instanceof EnrollmentServiceError && err.code === 'VALIDATION_ERROR'
  );

  await assert.rejects(
    () =>
      getEnrollmentById(
        createMockSupabase(state, IDS.advisor),
        IDS.missingEnrollment
      ),
    (err: unknown) =>
      err instanceof EnrollmentServiceError && err.code === 'NOT_FOUND'
  );
});

// ---------------------------------------------------------------------------
// 2. Logic thuần enrollment-flow.ts & format.ts
// ---------------------------------------------------------------------------

test('calculateFeePreview: tính đúng tiền giảm, số phải thu và thông báo lỗi mức giảm 0–50%', () => {
  assert.deepEqual(calculateFeePreview(3_000_000, ''), {
    valid: true,
    discountPercent: 0,
    discountAmount: 0,
    amountDue: 3_000_000,
    error: null,
  });

  assert.deepEqual(calculateFeePreview(3_000_000, '10'), {
    valid: true,
    discountPercent: 10,
    discountAmount: 300_000,
    amountDue: 2_700_000,
    error: null,
  });

  assert.deepEqual(calculateFeePreview(3_000_000, '50'), {
    valid: true,
    discountPercent: 50,
    discountAmount: 1_500_000,
    amountDue: 1_500_000,
    error: null,
  });

  assert.deepEqual(calculateFeePreview(1000, '33,33'), {
    valid: true,
    discountPercent: 33.33,
    discountAmount: 333,
    amountDue: 667,
    error: null,
  });

  const over = calculateFeePreview(3_000_000, '55');
  assert.equal(over.valid, false);
  assert.equal(over.amountDue, null);
  assert.match(over.error ?? '', /50%/);

  const negative = calculateFeePreview(3_000_000, '-5');
  assert.equal(negative.valid, false);

  const nonNum = calculateFeePreview(3_000_000, 'abc');
  assert.equal(nonNum.valid, false);
});

test('evaluateEnrollmentEligibility: kiểm tra trùng, trạng thái lớp, hết chỗ & BR08 đúng sinh nhật 18 tuổi', () => {
  const vnToday = new Date('2026-12-14T10:00:00+07:00');
  const openClass = {
    code: 'IELTS-F01',
    status: 'enrolling' as const,
    max_students: 20,
    remaining_seats: 2,
  };

  // Trùng đăng ký
  const dup = evaluateEnrollmentEligibility({
    student: { full_name: 'Trần Hoàng Nam', date_of_birth: '2010-03-18', active_guardian_count: 1 },
    classItem: openClass,
    existingEnrollmentId: IDS.enrollment1,
    referenceDate: vnToday,
  });
  assert.equal(dup.eligible, false);
  if (!dup.eligible) assert.equal(dup.reason, 'DUPLICATE_ENROLLMENT');

  // Lớp không ở trạng thái Đang tuyển sinh
  const closed = evaluateEnrollmentEligibility({
    student: { full_name: 'Phan Minh Anh', date_of_birth: '2008-12-14', active_guardian_count: 0 },
    classItem: { ...openClass, status: 'in_progress' },
    referenceDate: vnToday,
  });
  assert.equal(closed.eligible, false);
  if (!closed.eligible) assert.equal(closed.reason, 'CLASS_NOT_ENROLLING');

  // Lớp hết chỗ
  const full = evaluateEnrollmentEligibility({
    student: { full_name: 'Phan Minh Anh', date_of_birth: '2008-12-14', active_guardian_count: 0 },
    classItem: { ...openClass, remaining_seats: 0 },
    referenceDate: vnToday,
  });
  assert.equal(full.eligible, false);
  if (!full.eligible) assert.equal(full.reason, 'CLASS_FULL');

  // Trước sinh nhật 18 tuổi 1 ngày (13/12/2026) -> 17 tuổi, thiếu giám hộ -> chặn
  const beforeBirthday = evaluateEnrollmentEligibility({
    student: { full_name: 'Phan Minh Anh', date_of_birth: '2008-12-14', active_guardian_count: 0 },
    classItem: openClass,
    referenceDate: new Date('2026-12-13T10:00:00+07:00'),
  });
  assert.equal(beforeBirthday.eligible, false);
  if (!beforeBirthday.eligible) assert.equal(beforeBirthday.reason, 'GUARDIAN_REQUIRED');

  // Đúng sinh nhật 18 tuổi (14/12/2026) -> 18 tuổi -> hợp lệ không cần giám hộ
  const onBirthday = evaluateEnrollmentEligibility({
    student: { full_name: 'Phan Minh Anh', date_of_birth: '2008-12-14', active_guardian_count: 0 },
    classItem: openClass,
    referenceDate: vnToday,
  });
  assert.deepEqual(onBirthday, { eligible: true });

  // Dưới 18 tuổi có người giám hộ active -> hợp lệ
  const minorWithGuardian = evaluateEnrollmentEligibility({
    student: { full_name: 'Đỗ Bảo Ngọc', date_of_birth: '2014-06-22', active_guardian_count: 1 },
    classItem: openClass,
    referenceDate: vnToday,
  });
  assert.deepEqual(minorWithGuardian, { eligible: true });
});

test('classifySubmitError & format helpers: phân loại lỗi race condition/5xx và định dạng hiển thị', () => {
  assert.equal(classifySubmitError({ code: 'CLASS_FULL', status: 409 }), 'class_full_race');
  assert.equal(classifySubmitError({ code: 'DUPLICATE_ENROLLMENT', status: 409 }), 'duplicate');
  assert.equal(classifySubmitError({ code: 'CLASS_NOT_ENROLLING', status: 409 }), 'class_not_enrolling');
  assert.equal(classifySubmitError({ code: 'GUARDIAN_REQUIRED', status: 409 }), 'guardian_required');
  assert.equal(classifySubmitError({ code: 'INVALID_DISCOUNT', status: 400 }), 'invalid_discount');
  assert.equal(classifySubmitError({ status: 500 }), 'uncertain_reconcile');
  assert.equal(classifySubmitError({ isNetworkOrTimeout: true }), 'uncertain_reconcile');

  assert.equal(formatEnrollmentCode('77777777-7777-4777-8777-777777777701'), 'DK-77777777');
  assert.equal(formatDateVi('2026-12-18'), '18/12/2026');
  assert.equal(formatTodayVietnam(new Date('2026-12-18T10:00:00+07:00')), '18/12/2026');
  assert.match(formatVnd(2_700_000), /2\.700\.000\s*đ/);
});

// ---------------------------------------------------------------------------
// 3. Hợp đồng tĩnh API & trang /enrollments, /enrollments/new (GL-40)
// ---------------------------------------------------------------------------

test('GL-40 hợp đồng tĩnh: API có guard, không có PATCH/DELETE/admin client, trang đã nối UI thật', () => {
  const enrollmentsRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/enrollments/route.ts'),
    'utf8'
  );
  assert.ok(enrollmentsRoute.includes('authorizeApiRequest(API_ROLE_MATRIX.enrollmentsRead)'));
  assert.ok(enrollmentsRoute.includes('authorizeApiRequest(API_ROLE_MATRIX.enrollmentsWrite)'));
  assert.ok(enrollmentsRoute.includes('listEnrollmentsWithDetails'));
  assert.equal(/export\s+async\s+function\s+(PATCH|PUT|DELETE)\b/.test(enrollmentsRoute), false);
  assert.equal(enrollmentsRoute.includes('@/lib/supabase/admin'), false);

  const enrollmentDetailRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/enrollments/[id]/route.ts'),
    'utf8'
  );
  assert.ok(enrollmentDetailRoute.includes('authorizeApiRequest(API_ROLE_MATRIX.enrollmentsRead)'));
  assert.ok(enrollmentDetailRoute.includes('getEnrollmentById'));
  assert.equal(/export\s+async\s+function\s+(POST|PATCH|PUT|DELETE)\b/.test(enrollmentDetailRoute), false);
  assert.equal(enrollmentDetailRoute.includes('@/lib/supabase/admin'), false);

  const serviceContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/services/enrollments.service.ts'),
    'utf8'
  );
  assert.equal(serviceContent.includes('@/lib/supabase/admin'), false);

  const listPage = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/enrollments/page.tsx'),
    'utf8'
  );
  assert.ok(listPage.includes('EnrollmentsWorkspace'));
  assert.equal(listPage.includes('Placeholder'), false);

  const newPage = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/enrollments/new/page.tsx'),
    'utf8'
  );
  assert.ok(newPage.includes('NewEnrollmentFlow'));
  assert.equal(newPage.includes('Placeholder'), false);
});
