import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_SEED_PASSWORD,
  SEED_ACCOUNTS,
  SEED_CLASSES,
  SEED_CONSULT_REQUESTS,
  SEED_COURSES,
  SEED_ENROLLMENTS,
  SEED_GUARDIANS,
  SEED_IDS,
  SEED_PAYMENTS,
  SEED_PROGRAMS,
  SEED_STUDENTS,
  SEED_TEACHERS,
  calculateAmountDue,
  validateSeedDataset,
} from '../scripts/seed-data.mjs';
import { runSeed } from '../scripts/seed.mjs';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

type RowRecord = Record<string, unknown>;

interface MockAuthUser {
  id: string;
  email: string;
  password: string;
  email_confirm: boolean;
  user_metadata: Record<string, unknown>;
}

function createMockSeedAdminClient() {
  const authUsers = new Map<string, MockAuthUser>();
  let authSeq = 0;

  const tables = new Map<string, Map<string, RowRecord>>([
    ['profiles', new Map()],
    ['programs', new Map()],
    ['courses', new Map()],
    ['teachers', new Map()],
    ['classes', new Map()],
    ['students', new Map()],
    ['guardians', new Map()],
    ['enrollments', new Map()],
    ['payments', new Map()],
    ['consult_requests', new Map()],
  ]);

  const metrics = {
    paymentUpdateCalls: 0,
    paymentDeleteCalls: 0,
    paymentUpsertCalls: 0,
  };

  function getTable(table: string): Map<string, RowRecord> {
    const store = tables.get(table);
    if (!store) {
      throw new Error(`Bảng không tồn tại trong mock: ${table}`);
    }
    return store;
  }

  function validateClassRowUpdate(existing: RowRecord, next: RowRecord) {
    const oldStatus = String(existing.status);
    const newStatus = String(next.status ?? oldStatus);
    const teacherId = next.teacher_id ?? null;

    if (
      ['enrolling', 'in_progress', 'completed'].includes(newStatus) &&
      !teacherId
    ) {
      return { message: 'TEACHER_REQUIRED' };
    }

    if (newStatus !== oldStatus) {
      const valid =
        (oldStatus === 'preparing' &&
          (newStatus === 'enrolling' || newStatus === 'cancelled')) ||
        (oldStatus === 'enrolling' &&
          (newStatus === 'in_progress' || newStatus === 'cancelled')) ||
        (oldStatus === 'in_progress' && newStatus === 'completed');

      if (!valid) {
        return { message: 'INVALID_STATUS_TRANSITION' };
      }
    }

    const oldMax = Number(existing.max_students);
    const newMax = Number(next.max_students ?? oldMax);
    if (newMax < oldMax) {
      const enrolledCount = [...getTable('enrollments').values()].filter(
        (e) => e.class_id === existing.id
      ).length;
      if (newMax < enrolledCount) {
        return { message: 'MAX_STUDENTS_BELOW_ENROLLED' };
      }
    }

    return null;
  }

  const client = {
    auth: {
      admin: {
        async listUsers({
          page = 1,
          perPage = 200,
        }: { page?: number; perPage?: number } = {}) {
          const all = [...authUsers.values()];
          const start = (page - 1) * perPage;
          return {
            data: { users: all.slice(start, start + perPage) },
            error: null,
          };
        },
        async createUser(payload: {
          email: string;
          password: string;
          email_confirm?: boolean;
          user_metadata?: Record<string, unknown>;
        }) {
          for (const existing of authUsers.values()) {
            if (existing.email.toLowerCase() === payload.email.toLowerCase()) {
              return {
                data: { user: null },
                error: { message: 'User already registered' },
              };
            }
          }
          authSeq += 1;
          const id = `00000000-0000-4000-8000-${String(authSeq).padStart(12, '0')}`;
          const created: MockAuthUser = {
            id,
            email: payload.email,
            password: payload.password,
            email_confirm: Boolean(payload.email_confirm),
            user_metadata: payload.user_metadata ?? {},
          };
          authUsers.set(id, created);
          return { data: { user: created }, error: null };
        },
        async updateUserById(
          id: string,
          payload: {
            password?: string;
            email_confirm?: boolean;
            user_metadata?: Record<string, unknown>;
          }
        ) {
          const existing = authUsers.get(id);
          if (!existing) {
            return { data: { user: null }, error: { message: 'Not found' } };
          }
          const updated: MockAuthUser = {
            ...existing,
            password: payload.password ?? existing.password,
            email_confirm: payload.email_confirm ?? existing.email_confirm,
            user_metadata: payload.user_metadata ?? existing.user_metadata,
          };
          authUsers.set(id, updated);
          return { data: { user: updated }, error: null };
        },
      },
    },
    from(table: string) {
      const store = getTable(table);

      return {
        select(columns = '*') {
          void columns;
          const filters: Array<(row: RowRecord) => boolean> = [];

          const executeSelect = async () => {
            const rows = [...store.values()]
              .filter((row) => filters.every((fn) => fn(row)))
              .map((row) => ({ ...row }));
            return { data: rows, error: null };
          };

          const queryBuilder = {
            in(field: string, values: unknown[]) {
              const allowed = new Set(values);
              filters.push((row) => allowed.has(row[field]));
              return queryBuilder;
            },
            eq(field: string, value: unknown) {
              filters.push((row) => row[field] === value);
              return queryBuilder;
            },
            then<TResult1 = { data: RowRecord[]; error: null }, TResult2 = never>(
              onfulfilled?:
                | ((value: {
                    data: RowRecord[];
                    error: null;
                  }) => TResult1 | PromiseLike<TResult1>)
                | null,
              onrejected?:
                | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
                | null
            ) {
              return executeSelect().then(onfulfilled, onrejected);
            },
          };

          return queryBuilder;
        },

        async upsert(
          input: RowRecord | RowRecord[],
          options?: { onConflict?: string }
        ) {
          void options;
          const rows = Array.isArray(input) ? input : [input];
          if (table === 'payments') {
            metrics.paymentUpsertCalls += 1;
            for (const row of rows) {
              if (store.has(String(row.id))) {
                return { data: null, error: { message: 'PAYMENT_IMMUTABLE' } };
              }
            }
          }

          for (const row of rows) {
            const id = String(row.id);
            const existing = store.get(id);
            if (table === 'guardians' && existing?.is_active === true && row.is_active === false) {
              const studentId = String(existing.student_id);
              const student = getTable('students').get(studentId);
              const hasEnrollment = [...getTable('enrollments').values()].some(
                (e) => e.student_id === studentId
              );
              const birthYear = student ? Number(String(student.date_of_birth).slice(0, 4)) : 2000;
              if (2026 - birthYear < 18 && hasEnrollment) {
                const otherActive = [...store.values()].some(
                  (g) => g.student_id === studentId && g.id !== id && g.is_active === true
                );
                if (!otherActive) {
                  return { data: null, error: { message: 'LAST_GUARDIAN_REQUIRED' } };
                }
              }
            }
            store.set(id, { ...existing, ...row });
          }
          return { data: rows, error: null };
        },

        async insert(input: RowRecord | RowRecord[]) {
          const rows = Array.isArray(input) ? input : [input];
          for (const row of rows) {
            const id = String(row.id);
            if (store.has(id)) {
              return { data: null, error: { message: `duplicate key ${id}` } };
            }
            if (table === 'enrollments') {
              const dupPair = [...store.values()].some(
                (e) =>
                  e.student_id === row.student_id && e.class_id === row.class_id
              );
              if (dupPair) {
                return {
                  data: null,
                  error: { message: 'enrollments_student_class_unique' },
                };
              }
            }
            if (table === 'classes') {
              const err = validateClassRowUpdate({ status: row.status, max_students: 0 }, row);
              if (err && err.message === 'TEACHER_REQUIRED') {
                return { data: null, error: err };
              }
            }
            store.set(id, { ...row });
          }
          return { data: rows, error: null };
        },

        update(payload: RowRecord) {
          if (table === 'payments') {
            metrics.paymentUpdateCalls += 1;
          }
          return {
            async eq(field: string, value: unknown) {
              if (table === 'payments') {
                return { data: null, error: { message: 'PAYMENT_IMMUTABLE' } };
              }
              for (const [key, existing] of store.entries()) {
                if (existing[field] === value) {
                  const next = { ...existing, ...payload };
                  if (table === 'classes') {
                    const err = validateClassRowUpdate(existing, next);
                    if (err) {
                      return { data: null, error: err };
                    }
                  }
                  store.set(key, next);
                }
              }
              return { data: null, error: null };
            },
          };
        },

        delete() {
          if (table === 'payments') {
            metrics.paymentDeleteCalls += 1;
          }
          return {
            async eq() {
              if (table === 'payments') {
                return { data: null, error: { message: 'PAYMENT_IMMUTABLE' } };
              }
              return { data: null, error: null };
            },
          };
        },
      };
    },
  };

  return {
    admin: client as unknown as SupabaseClient,
    authUsers,
    tables,
    metrics,
  };
}

test('SEED_ACCOUNTS: đủ 4 vai trò chuẩn, email @globallink.edu.vn duy nhất và mật khẩu mặc định hợp lệ', () => {
  assert.equal(SEED_ACCOUNTS.length, 4);
  assert.ok(DEFAULT_SEED_PASSWORD.length >= 6);

  const roles = SEED_ACCOUNTS.map((a) => a.role).sort();
  assert.deepEqual(roles, ['academic', 'admin', 'advisor', 'cashier']);

  const emails = SEED_ACCOUNTS.map((a) => a.email);
  assert.equal(new Set(emails).size, 4);
  for (const account of SEED_ACCOUNTS) {
    assert.match(account.email, /@globallink\.edu\.vn$/);
    assert.equal(account.isActive, true);
    assert.ok(account.fullName.trim().length > 0);
  }
});

test('validateSeedDataset & quy tắc nghiệp vụ GL-61 / GL-63 / TC07–TC27', () => {
  assert.doesNotThrow(() => validateSeedDataset());

  // 1. View public_courses (GL-44): chỉ giữ khóa học active thuộc chương trình active -> 8/10
  const activeProgramIds = new Set(
    SEED_PROGRAMS.filter((p) => p.is_active).map((p) => p.id)
  );
  const publicCourses = SEED_COURSES.filter(
    (c) => c.is_active && activeProgramIds.has(c.program_id)
  );
  assert.equal(publicCourses.length, 8);

  // 2. View public_open_classes (GL-44) & bảng trạng thái 2.5.1
  const classStatuses = new Set(SEED_CLASSES.map((c) => c.status));
  assert.deepEqual(
    [...classStatuses].sort(),
    ['cancelled', 'completed', 'enrolling', 'in_progress', 'preparing']
  );

  const openClasses = SEED_CLASSES.filter((c) => c.status === 'enrolling');
  assert.equal(openClasses.length, 5);

  const enrollCountByClass = new Map<string, number>();
  for (const enr of SEED_ENROLLMENTS) {
    enrollCountByClass.set(
      enr.class_id,
      (enrollCountByClass.get(enr.class_id) ?? 0) + 1
    );
  }

  // TC11: TOEIC-600-K01 đầy sĩ số (2/2)
  const fullClass = SEED_CLASSES.find(
    (c) => c.id === SEED_IDS.classes.toeic600K01
  );
  assert.ok(fullClass);
  assert.equal(enrollCountByClass.get(fullClass.id), fullClass.max_students);

  // TC12: IELTS-65-K01 còn đúng 1 chỗ (1/2)
  const lastSeatClass = SEED_CLASSES.find(
    (c) => c.id === SEED_IDS.classes.ielts65K01
  );
  assert.ok(lastSeatClass);
  assert.equal(
    lastSeatClass.max_students - (enrollCountByClass.get(lastSeatClass.id) ?? 0),
    1
  );

  // BR04 / TC07: TOEIC-750-K01 ở trạng thái preparing và chưa gán giáo viên
  const preparingClass = SEED_CLASSES.find(
    (c) => c.id === SEED_IDS.classes.toeic750K01
  );
  assert.ok(preparingClass);
  assert.equal(preparingClass.status, 'preparing');
  assert.equal(preparingClass.teacher_id, null);

  // BR08 / TC13: HV-2026-007 dưới 18 tuổi chưa có người giám hộ & chưa đăng ký
  const minorWithoutGuardian = SEED_STUDENTS.find(
    (s) => s.id === SEED_IDS.students.hv007
  );
  assert.ok(minorWithoutGuardian);
  assert.equal(
    SEED_GUARDIANS.some((g) => g.student_id === minorWithoutGuardian.id),
    false
  );
  assert.equal(
    SEED_ENROLLMENTS.some((e) => e.student_id === minorWithoutGuardian.id),
    false
  );

  // SRS §2.5.2 ví dụ chuẩn: 6.000.000đ giảm 10% -> 5.400.000đ; đã thu 2.000.000đ -> còn nợ 3.400.000đ
  const sampleEnrollment = SEED_ENROLLMENTS.find(
    (e) => e.id === SEED_IDS.enrollments.e001
  );
  assert.ok(sampleEnrollment);
  assert.equal(calculateAmountDue(6_000_000, 10), 5_400_000);
  assert.equal(sampleEnrollment.amount_due, 5_400_000);
  const samplePaid = SEED_PAYMENTS.filter(
    (p) => p.enrollment_id === sampleEnrollment.id
  ).reduce((sum, p) => sum + p.amount, 0);
  assert.equal(samplePaid, 2_000_000);
  assert.equal(sampleEnrollment.amount_due - samplePaid, 3_400_000);

  // Công nợ có đủ 3 trạng thái: chưa thu, thu một phần, thu đủ
  const debtStates = SEED_ENROLLMENTS.map((e) => {
    const paid = SEED_PAYMENTS.filter((p) => p.enrollment_id === e.id).reduce(
      (sum, p) => sum + p.amount,
      0
    );
    if (paid === 0) return 'unpaid';
    if (paid < e.amount_due) return 'partial';
    return 'paid';
  });
  assert.ok(debtStates.includes('unpaid'));
  assert.ok(debtStates.includes('partial'));
  assert.ok(debtStates.includes('paid'));

  // BR17 / BR18: consult_requests đủ 4 trạng thái và đều có consent = true
  const consultStatuses = new Set(SEED_CONSULT_REQUESTS.map((c) => c.status));
  assert.deepEqual(
    [...consultStatuses].sort(),
    ['closed', 'done', 'new', 'processing']
  );
  assert.ok(SEED_CONSULT_REQUESTS.every((c) => c.consent === true));
});

test('runSeed: tạo đủ 4 tài khoản + dữ liệu và hoàn toàn idempotent khi chạy lại nhiều lần', async () => {
  const mock = createMockSeedAdminClient();
  const silentLogger = { info() {} };

  // Lần 1: tạo mới toàn bộ
  const firstRun = await runSeed({
    admin: mock.admin,
    logger: silentLogger,
  });

  assert.equal(firstRun.accounts.length, 4);
  assert.ok(firstRun.accounts.every((a) => a.action === 'created'));
  assert.equal(mock.authUsers.size, 4);
  assert.equal(mock.tables.get('profiles')?.size, 4);
  assert.equal(mock.tables.get('programs')?.size, SEED_PROGRAMS.length);
  assert.equal(mock.tables.get('courses')?.size, SEED_COURSES.length);
  assert.equal(mock.tables.get('teachers')?.size, SEED_TEACHERS.length);
  assert.equal(mock.tables.get('classes')?.size, SEED_CLASSES.length);
  assert.equal(mock.tables.get('students')?.size, SEED_STUDENTS.length);
  assert.equal(mock.tables.get('guardians')?.size, SEED_GUARDIANS.length);
  assert.equal(mock.tables.get('enrollments')?.size, SEED_ENROLLMENTS.length);
  assert.equal(mock.tables.get('payments')?.size, SEED_PAYMENTS.length);
  assert.equal(
    mock.tables.get('consult_requests')?.size,
    SEED_CONSULT_REQUESTS.length
  );

  // Lần 2: chạy lại ngay -> idempotent, không sửa/xóa payments, không nhân bản bản ghi
  const secondRun = await runSeed({
    admin: mock.admin,
    logger: silentLogger,
  });

  assert.ok(secondRun.accounts.every((a) => a.action === 'updated'));
  assert.equal(secondRun.counts.classesInserted, 0);
  assert.equal(secondRun.counts.classesUpdated, SEED_CLASSES.length);
  assert.equal(secondRun.counts.enrollmentsInserted, 0);
  assert.equal(secondRun.counts.enrollmentsSkipped, SEED_ENROLLMENTS.length);
  assert.equal(secondRun.counts.paymentsInserted, 0);
  assert.equal(secondRun.counts.paymentsSkipped, SEED_PAYMENTS.length);
  assert.equal(mock.metrics.paymentUpdateCalls, 0);
  assert.equal(mock.metrics.paymentDeleteCalls, 0);
  assert.equal(mock.metrics.paymentUpsertCalls, 0);

  // Lần 3: mô phỏng một lớp đã chuyển trạng thái thủ công (preparing -> enrolling)
  const classesStore = mock.tables.get('classes');
  const preparingRow = classesStore?.get(SEED_IDS.classes.toeic750K01);
  assert.ok(preparingRow);
  classesStore?.set(SEED_IDS.classes.toeic750K01, {
    ...preparingRow,
    teacher_id: SEED_IDS.teachers.ducHuy,
    status: 'enrolling',
  });

  const thirdRun = await runSeed({
    admin: mock.admin,
    logger: silentLogger,
  });
  assert.equal(thirdRun.counts.classesInserted, 0);
  assert.equal(
    classesStore?.get(SEED_IDS.classes.toeic750K01)?.status,
    'enrolling',
    'Chạy lại seed không được ghi đè ngược trạng thái lớp đã chuyển'
  );
});

test('supabase/seed.sql: đồng bộ UUID với seed-data.mjs, idempotent và không chạm auth.users/payments', () => {
  const sqlPath = path.join(ROOT_DIR, 'supabase/seed.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  assert.match(sql, /ON CONFLICT \(id\) DO NOTHING/i);
  assert.doesNotMatch(sql, /INSERT\s+INTO\s+auth\.users/i);
  assert.doesNotMatch(sql, /INSERT\s+INTO\s+public\.payments/i);

  const expectedIds = [
    ...SEED_PROGRAMS.map((p) => p.id),
    ...SEED_COURSES.map((c) => c.id),
    ...SEED_TEACHERS.map((t) => t.id),
    ...SEED_CLASSES.map((c) => c.id),
    ...SEED_STUDENTS.map((s) => s.id),
    ...SEED_GUARDIANS.map((g) => g.id),
    ...SEED_CONSULT_REQUESTS.filter((c) => c.status === 'new').map((c) => c.id),
  ];

  for (const id of expectedIds) {
    assert.ok(sql.includes(id), `supabase/seed.sql thiếu UUID ${id}`);
  }
});

test('Kiểm tra bảo mật tĩnh: scripts/seed*.mjs không import admin.ts và không lộ bí mật', () => {
  const seedScript = fs.readFileSync(
    path.join(ROOT_DIR, 'scripts/seed.mjs'),
    'utf8'
  );
  const seedData = fs.readFileSync(
    path.join(ROOT_DIR, 'scripts/seed-data.mjs'),
    'utf8'
  );

  assert.doesNotMatch(seedScript, /@\/lib\/supabase\/admin|lib\/supabase\/admin/);
  assert.doesNotMatch(seedScript, /AIza[0-9A-Za-z_-]{20,}|eyJ[0-9A-Za-z_-]{20,}/);
  assert.doesNotMatch(seedData, /AIza[0-9A-Za-z_-]{20,}|eyJ[0-9A-Za-z_-]{20,}/);
});
