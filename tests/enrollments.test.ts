import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { calculateAgeInVietnam } from '@/lib/api/validators';
import {
  calculateAmountDue,
  createEnrollmentWithChecks,
  EnrollmentServiceError,
  listEnrollments,
  mapEnrollmentRpcError,
  normalizeDiscountPercent,
  validateCreateEnrollmentPayload,
} from '@/services/enrollments.service';
import type {
  ClassRecord,
  Course,
  Enrollment,
  Guardian,
  Profile,
  Student,
} from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const IDS = {
  advisor: '11111111-1111-4111-8111-111111111101',
  advisorInactive: '11111111-1111-4111-8111-111111111102',
  admin: '11111111-1111-4111-8111-111111111103',
  academic: '11111111-1111-4111-8111-111111111104',
  cashier: '11111111-1111-4111-8111-111111111105',
  course: '22222222-2222-4222-8222-222222222201',
  classEnrolling: '33333333-3333-4333-8333-333333333301',
  classPreparing: '33333333-3333-4333-8333-333333333302',
  classInProgress: '33333333-3333-4333-8333-333333333303',
  classCompleted: '33333333-3333-4333-8333-333333333304',
  classCancelled: '33333333-3333-4333-8333-333333333305',
  classSingleSeat: '33333333-3333-4333-8333-333333333306',
  studentAdult1: '44444444-4444-4444-8444-444444444401',
  studentAdult2: '44444444-4444-4444-8444-444444444402',
  studentMinorNoGuardian: '44444444-4444-4444-8444-444444444403',
  studentMinorInactiveGuardian: '44444444-4444-4444-8444-444444444404',
  studentMissing: '44444444-4444-4444-8444-444444444499',
  classMissing: '33333333-3333-4333-8333-333333333399',
  guardianActive: '55555555-5555-4555-8555-555555555501',
  guardianInactive: '55555555-5555-4555-8555-555555555502',
  program: '66666666-6666-4666-8666-666666666601',
  teacher: '77777777-7777-4777-8777-777777777701',
};

interface MockState {
  profiles: Profile[];
  courses: Course[];
  classes: ClassRecord[];
  students: Student[];
  guardians: Guardian[];
  enrollments: Enrollment[];
  rpcCallCount: number;
  simulateMidTxFailure: boolean;
  referenceDate: Date;
}

function createSeedState(): MockState {
  const now = '2026-12-17T10:00:00.000Z';
  return {
    profiles: [
      { id: IDS.advisor, full_name: 'Tư vấn A', role: 'advisor', is_active: true, created_at: now, updated_at: now },
      { id: IDS.advisorInactive, full_name: 'Tư vấn khóa', role: 'advisor', is_active: false, created_at: now, updated_at: now },
      { id: IDS.admin, full_name: 'Quản trị', role: 'admin', is_active: true, created_at: now, updated_at: now },
      { id: IDS.academic, full_name: 'Học vụ', role: 'academic', is_active: true, created_at: now, updated_at: now },
      { id: IDS.cashier, full_name: 'Thu ngân', role: 'cashier', is_active: true, created_at: now, updated_at: now },
    ],
    courses: [
      {
        id: IDS.course,
        program_id: IDS.program,
        code: 'IELTS-65',
        name: 'IELTS Foundation',
        description: null,
        level: 'Intermediate',
        duration_weeks: 12,
        list_price: 6_000_000,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    classes: [
      { id: IDS.classEnrolling, code: 'L01', course_id: IDS.course, teacher_id: IDS.teacher, start_date: '2027-01-05', max_students: 2, schedule_text: 'T2-T4-T6', status: 'enrolling', created_by: IDS.academic, created_at: now, updated_at: now },
      { id: IDS.classPreparing, code: 'L02', course_id: IDS.course, teacher_id: IDS.teacher, start_date: '2027-01-10', max_students: 10, schedule_text: 'T3-T5', status: 'preparing', created_by: IDS.academic, created_at: now, updated_at: now },
      { id: IDS.classInProgress, code: 'L03', course_id: IDS.course, teacher_id: IDS.teacher, start_date: '2026-11-01', max_students: 10, schedule_text: 'T2-T4', status: 'in_progress', created_by: IDS.academic, created_at: now, updated_at: now },
      { id: IDS.classCompleted, code: 'L04', course_id: IDS.course, teacher_id: IDS.teacher, start_date: '2026-08-01', max_students: 10, schedule_text: 'T7-CN', status: 'completed', created_by: IDS.academic, created_at: now, updated_at: now },
      { id: IDS.classCancelled, code: 'L05', course_id: IDS.course, teacher_id: null, start_date: '2027-02-01', max_students: 10, schedule_text: null, status: 'cancelled', created_by: IDS.academic, created_at: now, updated_at: now },
      { id: IDS.classSingleSeat, code: 'L06', course_id: IDS.course, teacher_id: IDS.teacher, start_date: '2027-01-15', max_students: 1, schedule_text: 'T3-T5-T7', status: 'enrolling', created_by: IDS.academic, created_at: now, updated_at: now },
    ],
    students: [
      { id: IDS.studentAdult1, student_code: 'HV001', full_name: 'Nguyễn Văn An', date_of_birth: '2004-05-10', phone: '0901000001', email: null, created_by: IDS.advisor, created_at: now, updated_at: now },
      { id: IDS.studentAdult2, student_code: 'HV002', full_name: 'Trần Thị Bình', date_of_birth: '2005-08-20', phone: '0901000002', email: null, created_by: IDS.advisor, created_at: now, updated_at: now },
      { id: IDS.studentMinorNoGuardian, student_code: 'HV003', full_name: 'Lê Minh Châu', date_of_birth: '2012-03-15', phone: null, email: null, created_by: IDS.advisor, created_at: now, updated_at: now },
      { id: IDS.studentMinorInactiveGuardian, student_code: 'HV004', full_name: 'Phạm Quốc Dũng', date_of_birth: '2011-09-01', phone: null, email: null, created_by: IDS.advisor, created_at: now, updated_at: now },
    ],
    guardians: [
      { id: IDS.guardianInactive, student_id: IDS.studentMinorInactiveGuardian, full_name: 'Phạm Văn Hùng', relationship: 'Cha', phone: '0909000001', email: null, is_active: false, created_at: now, updated_at: now },
    ],
    enrollments: [],
    rpcCallCount: 0,
    simulateMidTxFailure: false,
    referenceDate: new Date('2026-12-17T10:00:00.000Z'),
  };
}

interface QueryResult<T> {
  data: T | null;
  error: { message: string; code: string; details?: string } | null;
  count?: number | null;
}

function createMockSupabase(state: MockState, currentUserId: string | null): SupabaseClient {
  const classLocks = new Map<string, Promise<void>>();
  let enrollmentSeq = 0;

  async function withClassRowLock<T>(classId: string, work: () => Promise<T>): Promise<T> {
    const previous = classLocks.get(classId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    classLocks.set(classId, previous.then(() => current));
    await previous;
    try {
      return await work();
    } finally {
      release();
    }
  }

  function makeTableBuilder(table: string) {
    const filters: Array<{ col: string; val: unknown }> = [];
    let limitVal: number | null = null;
    let rangeBounds: [number, number] | null = null;
    let orderCol: string | null = null;
    let orderAsc = true;
    let wantCount = false;

    const getRows = (): Array<Record<string, unknown>> => {
      switch (table) {
        case 'profiles':
          return state.profiles as unknown as Array<Record<string, unknown>>;
        case 'students':
          return state.students as unknown as Array<Record<string, unknown>>;
        case 'guardians':
          return state.guardians as unknown as Array<Record<string, unknown>>;
        case 'enrollments':
          return state.enrollments as unknown as Array<Record<string, unknown>>;
        default:
          return [];
      }
    };

    const runQuery = (): QueryResult<Array<Record<string, unknown>>> => {
      let rows = getRows().filter((row) =>
        filters.every((f) => row[f.col] === f.val)
      );
      const totalCount = rows.length;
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
        count: wantCount ? totalCount : null,
      };
    };

    const builder = {
      select(_columns?: string, options?: { count?: 'exact' }) {
        if (options?.count === 'exact') {
          wantCount = true;
        }
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push({ col, val });
        return builder;
      },
      limit(count: number) {
        limitVal = count;
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending ?? true;
        return builder;
      },
      range(from: number, to: number) {
        rangeBounds = [from, to];
        return Promise.resolve(runQuery());
      },
      async maybeSingle(): Promise<QueryResult<Record<string, unknown>>> {
        const res = runQuery();
        return {
          data: res.data?.[0] ?? null,
          error: null,
        };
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
          data: { user: { id: currentUserId, email: `${currentUserId}@globallink.local` } },
          error: null,
        };
      },
    },
    from(table: string) {
      return makeTableBuilder(table);
    },
    async rpc(
      fnName: string,
      args: { p_student_id: string; p_class_id: string; p_discount_percent?: number }
    ): Promise<QueryResult<Enrollment>> {
      state.rpcCallCount += 1;
      if (fnName !== 'create_enrollment') {
        return { data: null, error: { message: 'FUNCTION_NOT_FOUND', code: '42883' } };
      }

      if (!currentUserId) {
        return { data: null, error: { message: 'UNAUTHORIZED', code: 'P0001', details: 'AUTH_REQUIRED' } };
      }

      const profile = state.profiles.find((p) => p.id === currentUserId);
      if (!profile || !profile.is_active || profile.role !== 'advisor') {
        return { data: null, error: { message: 'FORBIDDEN', code: 'P0001', details: 'ADVISOR_ROLE_REQUIRED' } };
      }

      const rawDiscount = args.p_discount_percent ?? 0;
      if (rawDiscount < 0 || rawDiscount > 50) {
        return { data: null, error: { message: 'INVALID_DISCOUNT', code: 'P0001', details: 'DISCOUNT_OUT_OF_RANGE' } };
      }
      const discount = Math.round(rawDiscount * 100) / 100;

      return withClassRowLock(args.p_class_id, async () => {
        // Nhường microtask để 2 lời gọi đồng thời thực sự xếp hàng qua khóa dòng lớp
        await Promise.resolve();

        const cls = state.classes.find((c) => c.id === args.p_class_id);
        if (!cls) {
          return { data: null, error: { message: 'NOT_FOUND', code: 'P0001', details: 'CLASS_NOT_FOUND' } };
        }

        const student = state.students.find((s) => s.id === args.p_student_id);
        if (!student) {
          return { data: null, error: { message: 'NOT_FOUND', code: 'P0001', details: 'STUDENT_NOT_FOUND' } };
        }

        if (cls.status !== 'enrolling') {
          return { data: null, error: { message: 'CLASS_NOT_ENROLLING', code: 'P0001' } };
        }

        if (state.enrollments.some((e) => e.student_id === args.p_student_id && e.class_id === args.p_class_id)) {
          return { data: null, error: { message: 'DUPLICATE_ENROLLMENT', code: 'P0001' } };
        }

        const enrolledCount = state.enrollments.filter((e) => e.class_id === args.p_class_id).length;
        if (enrolledCount >= cls.max_students) {
          return { data: null, error: { message: 'CLASS_FULL', code: 'P0001' } };
        }

        const age = calculateAgeInVietnam(student.date_of_birth, state.referenceDate);
        if (age < 18) {
          const hasGuardian = state.guardians.some(
            (g) => g.student_id === args.p_student_id && g.is_active
          );
          if (!hasGuardian) {
            return { data: null, error: { message: 'GUARDIAN_REQUIRED', code: 'P0001' } };
          }
        }

        const course = state.courses.find((c) => c.id === cls.course_id);
        if (!course) {
          return { data: null, error: { message: 'NOT_FOUND', code: 'P0001', details: 'COURSE_NOT_FOUND' } };
        }

        if (state.simulateMidTxFailure) {
          return { data: null, error: { message: 'simulated disk write failure', code: 'XX000' } };
        }

        enrollmentSeq += 1;
        const created: Enrollment = {
          id: `88888888-8888-4888-8888-${String(enrollmentSeq).padStart(12, '0')}`,
          student_id: args.p_student_id,
          class_id: args.p_class_id,
          applied_fee: course.list_price,
          discount_percent: discount,
          amount_due: calculateAmountDue(course.list_price, discount),
          created_by: currentUserId,
          created_at: new Date(Date.UTC(2026, 11, 17, 10, 0, enrollmentSeq)).toISOString(),
        };
        state.enrollments.push(created);

        return { data: created, error: null };
      });
    },
  };

  return client as unknown as SupabaseClient;
}

// ---------------------------------------------------------------------------
// 1. Unit Test công thức mục 2.5.2 / 4.2 & tuổi múi giờ Việt Nam (S09.3)
// ---------------------------------------------------------------------------

test('Unit: công thức tính số phải thu (mục 2.5.2 / 4.2) và làm tròn đến đồng', () => {
  assert.equal(calculateAmountDue(6_000_000, 10), 5_400_000);
  assert.equal(calculateAmountDue(6_000_000, 0), 6_000_000);
  assert.equal(calculateAmountDue(6_000_000, 50), 3_000_000);
  assert.equal(calculateAmountDue(1001, 50), 501);
  assert.equal(calculateAmountDue(1000, 33.33), 667);
  assert.equal(calculateAmountDue(100, 33.5), 67);
  assert.equal(calculateAmountDue(100, 33.51), 66);
  assert.equal(calculateAmountDue(0, 25), 0);
  assert.equal(normalizeDiscountPercent(12.345), 12.35);

  assert.throws(
    () => calculateAmountDue(6_000_000, -0.01),
    (err: unknown) => err instanceof EnrollmentServiceError && err.code === 'INVALID_DISCOUNT'
  );
  assert.throws(
    () => calculateAmountDue(6_000_000, 50.01),
    (err: unknown) => err instanceof EnrollmentServiceError && err.code === 'INVALID_DISCOUNT'
  );
  assert.throws(
    () => calculateAmountDue(6_000_000, Number.NaN),
    (err: unknown) => err instanceof EnrollmentServiceError && err.code === 'INVALID_DISCOUNT'
  );
  assert.throws(
    () => calculateAmountDue(-100, 0),
    (err: unknown) => err instanceof EnrollmentServiceError && err.code === 'VALIDATION_ERROR'
  );
});

test('Unit: tính tuổi tại ngày đăng ký theo múi giờ Việt Nam (BR08)', () => {
  // 2026-12-16T17:30:00Z tương ứng 2026-12-17 00:30 ở Asia/Ho_Chi_Minh -> tròn 18 tuổi
  const vnBoundary = new Date('2026-12-16T17:30:00.000Z');
  assert.equal(calculateAgeInVietnam('2008-12-17', vnBoundary), 18);
  assert.equal(calculateAgeInVietnam('2008-12-18', vnBoundary), 17);
});

test('Unit: kiểm tra validateCreateEnrollmentPayload & mapEnrollmentRpcError', () => {
  const validSnake = validateCreateEnrollmentPayload({
    student_id: IDS.studentAdult1,
    class_id: IDS.classEnrolling,
  });
  assert.equal(validSnake.ok, true);
  if (validSnake.ok) {
    assert.equal(validSnake.data.discountPercent, 0);
  }

  const validCamel = validateCreateEnrollmentPayload({
    studentId: IDS.studentAdult1,
    classId: IDS.classEnrolling,
    discountPercent: 15.5,
  });
  assert.equal(validCamel.ok, true);
  if (validCamel.ok) {
    assert.equal(validCamel.data.discountPercent, 15.5);
  }

  const badUuid = validateCreateEnrollmentPayload({
    student_id: 'not-a-uuid',
    class_id: IDS.classEnrolling,
  });
  assert.deepEqual(badUuid, {
    ok: false,
    code: 'VALIDATION_ERROR',
    message: 'Mã học viên không hợp lệ',
    field: 'student_id',
  });

  const badDiscount = validateCreateEnrollmentPayload({
    student_id: IDS.studentAdult1,
    class_id: IDS.classEnrolling,
    discount_percent: 55,
  });
  assert.deepEqual(badDiscount, {
    ok: false,
    code: 'INVALID_DISCOUNT',
    field: 'discount_percent',
  });

  assert.equal(mapEnrollmentRpcError({ message: 'CLASS_NOT_ENROLLING', code: 'P0001' }).code, 'CLASS_NOT_ENROLLING');
  assert.equal(mapEnrollmentRpcError({ message: 'CLASS_FULL', code: 'P0001' }).code, 'CLASS_FULL');
  assert.equal(mapEnrollmentRpcError({ message: 'DUPLICATE_ENROLLMENT', code: 'P0001' }).code, 'DUPLICATE_ENROLLMENT');
  assert.equal(mapEnrollmentRpcError({ message: 'GUARDIAN_REQUIRED', code: 'P0001' }).code, 'GUARDIAN_REQUIRED');
  assert.equal(
    mapEnrollmentRpcError({ message: 'NOT_FOUND', code: 'P0001', details: 'CLASS_NOT_FOUND' }).field,
    'class_id'
  );
  assert.equal(mapEnrollmentRpcError({ message: 'duplicate key', code: '23505' }).code, 'DUPLICATE_ENROLLMENT');

  const internalErr = mapEnrollmentRpcError({ message: 'raw pg stack trace secret', code: 'XX000' });
  assert.equal(internalErr.code, 'INTERNAL_ERROR');
  assert.equal(internalErr.overrideMessage, undefined);
});

// ---------------------------------------------------------------------------
// 2. Ca kiểm thử TC08–TC15, BR13 và phân quyền GET /api/enrollments
// ---------------------------------------------------------------------------

test('TC08 (BR05): từ chối đăng ký khi lớp không ở trạng thái Đang tuyển sinh', async () => {
  const nonEnrollingClasses = [
    IDS.classPreparing,
    IDS.classInProgress,
    IDS.classCompleted,
    IDS.classCancelled,
  ];

  for (const classId of nonEnrollingClasses) {
    const state = createSeedState();
    const client = createMockSupabase(state, IDS.advisor);
    await assert.rejects(
      () =>
        createEnrollmentWithChecks(
          client,
          { studentId: IDS.studentAdult1, classId, discountPercent: 0 },
          state.referenceDate
        ),
      (err: unknown) =>
        err instanceof EnrollmentServiceError && err.code === 'CLASS_NOT_ENROLLING'
    );
    assert.equal(state.enrollments.length, 0);
  }
});

test('TC09 (FR08, BR09, BR10): đăng ký thành công lớp Đang tuyển sinh và lưu đúng số phải thu', async () => {
  const state = createSeedState();
  const client = createMockSupabase(state, IDS.advisor);

  const created = await createEnrollmentWithChecks(
    client,
    {
      studentId: IDS.studentAdult1,
      classId: IDS.classEnrolling,
      discountPercent: 10,
    },
    state.referenceDate
  );

  assert.equal(created.student_id, IDS.studentAdult1);
  assert.equal(created.class_id, IDS.classEnrolling);
  assert.equal(created.applied_fee, 6_000_000);
  assert.equal(created.discount_percent, 10);
  assert.equal(created.amount_due, 5_400_000);
  assert.equal(created.created_by, IDS.advisor);
  assert.equal(state.enrollments.length, 1);
});

test('TC10 (BR07): từ chối học viên đăng ký trùng cùng một lớp', async () => {
  const state = createSeedState();
  const client = createMockSupabase(state, IDS.advisor);

  await createEnrollmentWithChecks(
    client,
    { studentId: IDS.studentAdult1, classId: IDS.classEnrolling, discountPercent: 0 },
    state.referenceDate
  );

  await assert.rejects(
    () =>
      createEnrollmentWithChecks(
        client,
        { studentId: IDS.studentAdult1, classId: IDS.classEnrolling, discountPercent: 0 },
        state.referenceDate
      ),
    (err: unknown) =>
      err instanceof EnrollmentServiceError && err.code === 'DUPLICATE_ENROLLMENT'
  );
  assert.equal(state.enrollments.length, 1);
});

test('TC11 (BR06): từ chối khi lớp đã đạt sĩ số tối đa', async () => {
  const state = createSeedState();
  const client = createMockSupabase(state, IDS.advisor);

  await createEnrollmentWithChecks(
    client,
    { studentId: IDS.studentAdult1, classId: IDS.classSingleSeat, discountPercent: 0 },
    state.referenceDate
  );

  await assert.rejects(
    () =>
      createEnrollmentWithChecks(
        client,
        { studentId: IDS.studentAdult2, classId: IDS.classSingleSeat, discountPercent: 0 },
        state.referenceDate
      ),
    (err: unknown) =>
      err instanceof EnrollmentServiceError && err.code === 'CLASS_FULL'
  );
  assert.equal(state.enrollments.length, 1);
});

test('TC12 (BR06 đồng thời): hai yêu cầu tranh chỗ cuối cùng -> đúng 1 thành công, 1 CLASS_FULL', async () => {
  const state = createSeedState();
  const client1 = createMockSupabase(state, IDS.advisor);
  const client2 = createMockSupabase(state, IDS.advisor);

  const results = await Promise.allSettled([
    createEnrollmentWithChecks(
      client1,
      { studentId: IDS.studentAdult1, classId: IDS.classSingleSeat, discountPercent: 0 },
      state.referenceDate
    ),
    createEnrollmentWithChecks(
      client2,
      { studentId: IDS.studentAdult2, classId: IDS.classSingleSeat, discountPercent: 0 },
      state.referenceDate
    ),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');

  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.ok(
    rejected[0].reason instanceof EnrollmentServiceError &&
      rejected[0].reason.code === 'CLASS_FULL'
  );
  assert.equal(state.enrollments.length, 1);
});

test('TC13 (BR08): học viên dưới 18 tuổi chưa có người giám hộ active bị từ chối trước khi gọi RPC, bổ sung xong thì thành công', async () => {
  const state = createSeedState();
  const client = createMockSupabase(state, IDS.advisor);

  await assert.rejects(
    () =>
      createEnrollmentWithChecks(
        client,
        { studentId: IDS.studentMinorNoGuardian, classId: IDS.classEnrolling, discountPercent: 0 },
        state.referenceDate
      ),
    (err: unknown) =>
      err instanceof EnrollmentServiceError && err.code === 'GUARDIAN_REQUIRED'
  );
  assert.equal(state.rpcCallCount, 0);

  await assert.rejects(
    () =>
      createEnrollmentWithChecks(
        client,
        {
          studentId: IDS.studentMinorInactiveGuardian,
          classId: IDS.classEnrolling,
          discountPercent: 0,
        },
        state.referenceDate
      ),
    (err: unknown) =>
      err instanceof EnrollmentServiceError && err.code === 'GUARDIAN_REQUIRED'
  );
  assert.equal(state.rpcCallCount, 0);

  state.guardians.push({
    id: IDS.guardianActive,
    student_id: IDS.studentMinorNoGuardian,
    full_name: 'Lê Văn Ba',
    relationship: 'Cha',
    phone: '0909888777',
    email: null,
    is_active: true,
    created_at: '2026-12-17T10:00:00.000Z',
    updated_at: '2026-12-17T10:00:00.000Z',
  });

  const enrolled = await createEnrollmentWithChecks(
    client,
    { studentId: IDS.studentMinorNoGuardian, classId: IDS.classEnrolling, discountPercent: 5 },
    state.referenceDate
  );
  assert.equal(state.rpcCallCount, 1);
  assert.equal(enrolled.amount_due, 5_700_000);
});

test('TC14 (BR09): đổi học phí khóa học không làm thay đổi khoản phải thu của đăng ký cũ', async () => {
  const state = createSeedState();
  const client = createMockSupabase(state, IDS.advisor);

  const first = await createEnrollmentWithChecks(
    client,
    { studentId: IDS.studentAdult1, classId: IDS.classEnrolling, discountPercent: 10 },
    state.referenceDate
  );

  // Tăng học phí niêm yết của khóa học sau khi đã có đăng ký
  state.courses[0].list_price = 7_500_000;

  assert.equal(first.applied_fee, 6_000_000);
  assert.equal(first.amount_due, 5_400_000);

  const second = await createEnrollmentWithChecks(
    client,
    { studentId: IDS.studentAdult2, classId: IDS.classEnrolling, discountPercent: 10 },
    state.referenceDate
  );
  assert.equal(second.applied_fee, 7_500_000);
  assert.equal(second.amount_due, 6_750_000);
});

test('TC15 (BR02, BR10): từ chối mức giảm ngoài 0–50% và tài khoản không có quyền Tư vấn', async () => {
  const state = createSeedState();
  const advisorClient = createMockSupabase(state, IDS.advisor);

  for (const invalidDiscount of [-1, 51]) {
    await assert.rejects(
      () =>
        createEnrollmentWithChecks(
          advisorClient,
          {
            studentId: IDS.studentAdult1,
            classId: IDS.classEnrolling,
            discountPercent: invalidDiscount,
          },
          state.referenceDate
        ),
      (err: unknown) =>
        err instanceof EnrollmentServiceError && err.code === 'INVALID_DISCOUNT'
    );
  }

  const anonClient = createMockSupabase(state, null);
  await assert.rejects(
    () =>
      createEnrollmentWithChecks(
        anonClient,
        { studentId: IDS.studentAdult1, classId: IDS.classEnrolling, discountPercent: 0 },
        state.referenceDate
      ),
    (err: unknown) =>
      err instanceof EnrollmentServiceError && err.code === 'UNAUTHORIZED'
  );

  for (const forbiddenUserId of [
    IDS.admin,
    IDS.academic,
    IDS.cashier,
    IDS.advisorInactive,
  ]) {
    const client = createMockSupabase(state, forbiddenUserId);
    await assert.rejects(
      () =>
        createEnrollmentWithChecks(
          client,
          { studentId: IDS.studentAdult1, classId: IDS.classEnrolling, discountPercent: 0 },
          state.referenceDate
        ),
      (err: unknown) =>
        err instanceof EnrollmentServiceError && err.code === 'FORBIDDEN'
    );
  }
});

test('BR13: lỗi giữa giao dịch khi ghi đăng ký không để lại dữ liệu dở dang', async () => {
  const state = createSeedState();
  state.simulateMidTxFailure = true;
  const client = createMockSupabase(state, IDS.advisor);

  await assert.rejects(
    () =>
      createEnrollmentWithChecks(
        client,
        { studentId: IDS.studentAdult1, classId: IDS.classEnrolling, discountPercent: 10 },
        state.referenceDate
      ),
    (err: unknown) =>
      err instanceof EnrollmentServiceError && err.code === 'INTERNAL_ERROR'
  );
  assert.equal(state.enrollments.length, 0);
});

test('GET listEnrollments: phân quyền đọc theo ma trận (Tư vấn, Học vụ, Thu ngân)', async () => {
  const state = createSeedState();
  const advisorClient = createMockSupabase(state, IDS.advisor);
  await createEnrollmentWithChecks(
    advisorClient,
    { studentId: IDS.studentAdult1, classId: IDS.classEnrolling, discountPercent: 0 },
    state.referenceDate
  );

  for (const readerId of [IDS.advisor, IDS.academic, IDS.cashier]) {
    const res = await listEnrollments(createMockSupabase(state, readerId), {
      page: 1,
      pageSize: 20,
      classId: IDS.classEnrolling,
    });
    assert.equal(res.items.length, 1);
    assert.equal(res.pagination.total, 1);
  }

  await assert.rejects(
    () => listEnrollments(createMockSupabase(state, IDS.admin), { page: 1, pageSize: 20 }),
    (err: unknown) => err instanceof EnrollmentServiceError && err.code === 'FORBIDDEN'
  );
  await assert.rejects(
    () => listEnrollments(createMockSupabase(state, null), { page: 1, pageSize: 20 }),
    (err: unknown) => err instanceof EnrollmentServiceError && err.code === 'UNAUTHORIZED'
  );
});

test('SQL migration: kiểm tra cấu trúc an toàn của create_enrollment', () => {
  const sqlPath = path.join(
    ROOT_DIR,
    'supabase/migrations/20261217120000_create_enrollment_rpc.sql'
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');

  assert.match(sql, /SECURITY DEFINER/);
  assert.match(sql, /SET search_path = ''/);
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /Asia\/Ho_Chi_Minh/);
  assert.match(sql, /ROUND\(\(v_list_price \* \(100 - v_discount_percent\)\) \/ 100\.0, 0\)/);
  assert.match(sql, /REVOKE INSERT, UPDATE, DELETE, TRUNCATE[\s\S]*ON TABLE public\.enrollments/);
  assert.match(sql, /GRANT EXECUTE[\s\S]*ON FUNCTION public\.create_enrollment\(UUID, UUID, NUMERIC\)[\s\S]*TO authenticated/);
});
