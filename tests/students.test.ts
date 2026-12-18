import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { calculateAgeInVietnam } from '@/lib/api/validators';
import {
  StudentServiceError,
  createStudent,
  generateNextStudentCode,
  getAdultCutoffDateInVietnam,
  getStudentById,
  isValidIsoCalendarDate,
  listStudents,
  mapStudentDbError,
  normalizeCashierStudentRow,
  normalizeGuardianRow,
  normalizeStudentEnrollmentRow,
  normalizeStudentRow,
  parseAgeGroupFilter,
  updateStudent,
  validateCreateStudentPayload,
  validateDateOfBirth,
  validateUpdateStudentPayload,
} from '@/services/students.service';
import type { StudentDetail } from '@/services/students.service';
import type { CashierStudent } from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const STUDENT_UUID_1 = '50000000-0000-4000-8000-000000000001';
const STUDENT_UUID_2 = '50000000-0000-4000-8000-000000000002';
const GUARDIAN_UUID_1 = '60000000-0000-4000-8000-000000000001';
const ENROLLMENT_UUID_1 = '70000000-0000-4000-8000-000000000001';
const CLASS_UUID_1 = '40000000-0000-4000-8000-000000000001';
const ADVISOR_UUID = '90000000-0000-4000-8000-000000000003';

const REF_DATE = new Date('2026-12-18T10:00:00.000Z');

interface MockQueryCapture {
  table: string;
  op: 'select' | 'insert' | 'update';
  filters: Array<{ method: string; args: unknown[] }>;
  payload?: unknown;
}

function createStudentsMockClient(
  handler: (
    capture: MockQueryCapture,
    index: number
  ) => {
    data?: unknown;
    count?: number | null;
    error?: { message?: string; code?: string; details?: string } | null;
  }
): { client: SupabaseClient; captures: MockQueryCapture[] } {
  const captures: MockQueryCapture[] = [];

  const client = {
    from(table: string) {
      const capture: MockQueryCapture = {
        table,
        op: 'select',
        filters: [],
      };
      captures.push(capture);
      const callIndex = captures.length - 1;

      const resultProxy = () => handler(capture, callIndex);

      const builder: Record<string, unknown> = {
        select(...args: unknown[]) {
          if (capture.op === 'select') {
            capture.filters.push({ method: 'select', args });
          }
          return builder;
        },
        insert(payload: unknown) {
          capture.op = 'insert';
          capture.payload = payload;
          return builder;
        },
        update(payload: unknown) {
          capture.op = 'update';
          capture.payload = payload;
          return builder;
        },
        eq(col: string, val: unknown) {
          capture.filters.push({ method: 'eq', args: [col, val] });
          return builder;
        },
        gt(col: string, val: unknown) {
          capture.filters.push({ method: 'gt', args: [col, val] });
          return builder;
        },
        lte(col: string, val: unknown) {
          capture.filters.push({ method: 'lte', args: [col, val] });
          return builder;
        },
        like(col: string, val: unknown) {
          capture.filters.push({ method: 'like', args: [col, val] });
          return builder;
        },
        in(col: string, val: unknown) {
          capture.filters.push({ method: 'in', args: [col, val] });
          return builder;
        },
        or(expr: string) {
          capture.filters.push({ method: 'or', args: [expr] });
          return builder;
        },
        order(col: string, opts?: unknown) {
          capture.filters.push({ method: 'order', args: [col, opts] });
          return builder;
        },
        limit(n: number) {
          capture.filters.push({ method: 'limit', args: [n] });
          return builder;
        },
        range(from: number, to: number) {
          capture.filters.push({ method: 'range', args: [from, to] });
          return Promise.resolve(resultProxy());
        },
        maybeSingle() {
          return Promise.resolve(resultProxy());
        },
        single() {
          return Promise.resolve(resultProxy());
        },
        then(
          onFulfilled?: (val: unknown) => unknown,
          onRejected?: (err: unknown) => unknown
        ) {
          return Promise.resolve(resultProxy()).then(onFulfilled, onRejected);
        },
      };

      return builder;
    },
  };

  return {
    client: client as unknown as SupabaseClient,
    captures,
  };
}

// ---------------------------------------------------------------------------
// 1. Unit test kiểm tra ngày sinh, tuổi BR08, bộ lọc & payload
// ---------------------------------------------------------------------------

test('validators: validateDateOfBirth, isValidIsoCalendarDate, parseAgeGroupFilter & getAdultCutoffDateInVietnam', () => {
  assert.equal(isValidIsoCalendarDate('2012-02-29'), true);
  assert.equal(isValidIsoCalendarDate('2023-02-29'), false);
  assert.equal(isValidIsoCalendarDate('2014-02-31'), false);
  assert.equal(isValidIsoCalendarDate('18/03/2010'), false);

  const invalidCalendar = validateDateOfBirth('2014-02-31', REF_DATE);
  assert.equal(invalidCalendar.ok, false);
  if (!invalidCalendar.ok) {
    assert.equal(invalidCalendar.field, 'date_of_birth');
  }

  const futureDob = validateDateOfBirth('2026-12-19', REF_DATE);
  assert.equal(futureDob.ok, false);
  if (!futureDob.ok) {
    assert.equal(futureDob.field, 'date_of_birth');
  }

  const tooOldDob = validateDateOfBirth('1899-12-31', REF_DATE);
  assert.equal(tooOldDob.ok, false);

  const validLeapDob = validateDateOfBirth('2012-02-29', REF_DATE);
  assert.deepEqual(validLeapDob, { ok: true, data: '2012-02-29' });

  // Đối chiếu cutoff 18 tuổi với calculateAgeInVietnam tại ngày thường & ngày nhuận
  const cutoffNormal = getAdultCutoffDateInVietnam(REF_DATE);
  assert.equal(cutoffNormal, '2008-12-18');
  assert.equal(calculateAgeInVietnam('2008-12-18', REF_DATE), 18);
  assert.equal(calculateAgeInVietnam('2008-12-19', REF_DATE), 17);

  const leapRef = new Date('2024-02-29T10:00:00.000Z');
  assert.equal(getAdultCutoffDateInVietnam(leapRef), '2006-02-28');

  assert.deepEqual(parseAgeGroupFilter(null), { ok: true, value: undefined });
  assert.deepEqual(parseAgeGroupFilter('all'), { ok: true, value: undefined });
  assert.deepEqual(parseAgeGroupFilter('minor'), { ok: true, value: 'minor' });
  assert.deepEqual(parseAgeGroupFilter('under18'), { ok: true, value: 'minor' });
  assert.deepEqual(parseAgeGroupFilter('adult'), { ok: true, value: 'adult' });
  assert.deepEqual(parseAgeGroupFilter('18plus'), { ok: true, value: 'adult' });
  assert.deepEqual(parseAgeGroupFilter('unknown'), { ok: false });
});

test('validators: validateCreateStudentPayload & validateUpdateStudentPayload chuẩn hóa đầy đủ', () => {
  assert.equal(validateCreateStudentPayload(null, REF_DATE).ok, false);
  assert.equal(validateCreateStudentPayload([], REF_DATE).ok, false);

  const missingName = validateCreateStudentPayload(
    { full_name: '   ', date_of_birth: '2010-03-18' },
    REF_DATE
  );
  assert.equal(missingName.ok, false);
  if (!missingName.ok) {
    assert.equal(missingName.field, 'full_name');
  }

  const badCode = validateCreateStudentPayload(
    {
      student_code: 'HV 001!',
      full_name: 'Trần Hoàng Nam',
      date_of_birth: '2010-03-18',
    },
    REF_DATE
  );
  assert.equal(badCode.ok, false);
  if (!badCode.ok) {
    assert.equal(badCode.field, 'student_code');
  }

  const badPhone = validateCreateStudentPayload(
    {
      full_name: 'Trần Hoàng Nam',
      date_of_birth: '2010-03-18',
      phone: '090abc',
    },
    REF_DATE
  );
  assert.equal(badPhone.ok, false);
  if (!badPhone.ok) {
    assert.equal(badPhone.field, 'phone');
  }

  const badEmail = validateCreateStudentPayload(
    {
      full_name: 'Trần Hoàng Nam',
      date_of_birth: '2010-03-18',
      email: 'sai-dinh-dang@',
    },
    REF_DATE
  );
  assert.equal(badEmail.ok, false);
  if (!badEmail.ok) {
    assert.equal(badEmail.field, 'email');
  }

  const minimalCreate = validateCreateStudentPayload(
    {
      studentCode: '   ',
      fullName: '  Đỗ Bảo Ngọc  ',
      dateOfBirth: '2014-06-22',
      phone: '',
      email: null,
    },
    REF_DATE
  );
  assert.deepEqual(minimalCreate, {
    ok: true,
    data: {
      studentCode: null,
      fullName: 'Đỗ Bảo Ngọc',
      dateOfBirth: '2014-06-22',
      phone: null,
      email: null,
    },
  });

  const fullCreate = validateCreateStudentPayload(
    {
      student_code: '  hv-2026-011  ',
      full_name: '  Trần Hoàng Nam ',
      date_of_birth: '2010-03-18',
      phone: ' 0912 345 011 ',
      email: '  Nam.Tran@Example.COM ',
    },
    REF_DATE
  );
  assert.deepEqual(fullCreate, {
    ok: true,
    data: {
      studentCode: 'HV-2026-011',
      fullName: 'Trần Hoàng Nam',
      dateOfBirth: '2010-03-18',
      phone: '0912 345 011',
      email: 'nam.tran@example.com',
    },
  });

  // Update payload
  assert.equal(validateUpdateStudentPayload({}, REF_DATE).ok, false);
  const emptyCodePatch = validateUpdateStudentPayload(
    { student_code: '   ' },
    REF_DATE
  );
  assert.equal(emptyCodePatch.ok, false);
  if (!emptyCodePatch.ok) {
    assert.equal(emptyCodePatch.field, 'student_code');
  }

  const validPatch = validateUpdateStudentPayload(
    {
      studentCode: ' hv-2026-099 ',
      phone: '',
      email: '  HOANGNAM@example.com ',
      created_by: 'should-be-ignored',
    },
    REF_DATE
  );
  assert.deepEqual(validPatch, {
    ok: true,
    data: {
      studentCode: 'HV-2026-099',
      phone: null,
      email: 'hoangnam@example.com',
    },
  });
});

test('helpers: mapStudentDbError & row normalizers', () => {
  assert.equal(mapStudentDbError({ code: '42501' }).code, 'FORBIDDEN');
  const conflict = mapStudentDbError({ code: '23505' });
  assert.equal(conflict.code, 'CONFLICT');
  assert.equal(conflict.field, 'student_code');
  assert.equal(mapStudentDbError({ code: '22P02' }).code, 'VALIDATION_ERROR');
  assert.equal(mapStudentDbError({ code: '23514' }).code, 'VALIDATION_ERROR');
  assert.equal(mapStudentDbError({ code: 'PGRST116' }).code, 'NOT_FOUND');
  assert.equal(mapStudentDbError({ code: 'OTHER' }).code, 'INTERNAL_ERROR');

  const cashierRow = normalizeCashierStudentRow({
    id: STUDENT_UUID_1,
    student_code: 'HV-2026-001',
    full_name: 'Nguyễn Văn An',
    phone: '0912345001',
    email: 'must-strip@example.com',
    date_of_birth: '2001-05-14',
  });
  assert.deepEqual(Object.keys(cashierRow).sort(), [
    'full_name',
    'id',
    'phone',
    'student_code',
  ]);

  const student = normalizeStudentRow({
    id: STUDENT_UUID_1,
    student_code: 'HV-2026-001',
    full_name: 'Nguyễn Văn An',
    date_of_birth: '2001-05-14',
    phone: '0912345001',
    email: 'an@example.com',
    created_by: ADVISOR_UUID,
    created_at: '2026-12-18T00:00:00Z',
    updated_at: '2026-12-18T00:00:00Z',
  });
  assert.equal(student.student_code, 'HV-2026-001');

  const guardian = normalizeGuardianRow({
    id: GUARDIAN_UUID_1,
    student_id: STUDENT_UUID_1,
    full_name: 'Nguyễn Thị Mai',
    relationship: 'Mẹ',
    phone: '0988111001',
    email: null,
    is_active: true,
    created_at: '2026-12-18T00:00:00Z',
    updated_at: '2026-12-18T00:00:00Z',
  });
  assert.equal(guardian.relationship, 'Mẹ');

  const enrollment = normalizeStudentEnrollmentRow({
    id: ENROLLMENT_UUID_1,
    class_id: CLASS_UUID_1,
    applied_fee: '6000000',
    discount_percent: '10',
    amount_due: '5400000',
    created_at: '2026-12-10T09:00:00Z',
    classes: {
      code: 'IELTS-FND-K01',
      start_date: '2027-01-12',
      schedule_text: 'T3-T5-T7',
      status: 'enrolling',
      courses: { code: 'IELTS-FND', name: 'IELTS Foundation 5.0+' },
    },
  });
  assert.equal(enrollment.amount_due, 5400000);
  assert.equal(enrollment.class_code, 'IELTS-FND-K01');
  assert.equal(enrollment.course_name, 'IELTS Foundation 5.0+');

  assert.throws(
    () => normalizeCashierStudentRow({ id: 123 }),
    (err: unknown) =>
      err instanceof StudentServiceError && err.code === 'INTERNAL_ERROR'
  );
});

// ---------------------------------------------------------------------------
// 2. Unit test phân quyền 3 mức & CRUD nghiệp vụ (mock SupabaseClient)
// ---------------------------------------------------------------------------

test('students service: listStudents cho Tư vấn/Học vụ đếm batch giám hộ & đăng ký, lọc nhóm tuổi BR08', async () => {
  const { client, captures } = createStudentsMockClient((capture) => {
    if (capture.table === 'students') {
      return {
        count: 2,
        data: [
          {
            id: STUDENT_UUID_1,
            student_code: 'HV-2026-005',
            full_name: 'Võ Gia Em',
            date_of_birth: '2015-06-18',
            phone: '0912345005',
            email: null,
            created_by: ADVISOR_UUID,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
          },
          {
            id: STUDENT_UUID_2,
            student_code: 'HV-2026-007',
            full_name: 'Bùi Quốc Khánh',
            date_of_birth: '2016-02-11',
            phone: '0912345007',
            email: null,
            created_by: ADVISOR_UUID,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
          },
        ],
      };
    }

    if (capture.table === 'guardians') {
      return {
        data: [
          { student_id: STUDENT_UUID_1, is_active: true },
          { student_id: STUDENT_UUID_1, is_active: false },
        ],
      };
    }

    if (capture.table === 'enrollments') {
      return {
        data: [{ student_id: STUDENT_UUID_1 }],
      };
    }

    return { data: [] };
  });

  const result = await listStudents(client, 'academic', {
    page: 1,
    pageSize: 10,
    search: 'Gia,(Em)%_',
    ageGroup: 'minor',
    referenceDate: REF_DATE,
  });

  const items = result.items as StudentDetail[];
  assert.equal(items.length, 2);
  assert.equal(items[0].is_minor, true);
  assert.equal(items[0].age, 11);
  assert.equal(items[0].active_guardian_count, 1);
  assert.equal(items[0].total_guardian_count, 2);
  assert.equal(items[0].needs_guardian, false);
  assert.equal(items[0].enrollment_count, 1);

  assert.equal(items[1].is_minor, true);
  assert.equal(items[1].active_guardian_count, 0);
  assert.equal(items[1].needs_guardian, true);
  assert.equal(items[1].enrollment_count, 0);

  const studentQuery = captures.find((c) => c.table === 'students');
  assert.ok(studentQuery);
  assert.ok(
    studentQuery.filters.some(
      (f) => f.method === 'gt' && f.args[0] === 'date_of_birth' && f.args[1] === '2008-12-18'
    )
  );
  const orFilter = studentQuery.filters.find((f) => f.method === 'or');
  assert.equal(
    String(orFilter?.args[0]),
    'student_code.ilike.%Gia Em%,full_name.ilike.%Gia Em%,phone.ilike.%Gia Em%,email.ilike.%Gia Em%'
  );
});

test('students service: Thu ngân chỉ truy vấn cashier_students (4 cột), không chạm bảng gốc và bị chặn lọc tuổi', async () => {
  const { client, captures } = createStudentsMockClient((capture) => {
    if (capture.table === 'cashier_students') {
      return {
        count: 1,
        data: [
          {
            id: STUDENT_UUID_1,
            student_code: 'HV-2026-001',
            full_name: 'Nguyễn Văn An',
            phone: '0912345001',
          },
        ],
      };
    }
    throw new Error(`Thu ngân không được truy vấn bảng ${capture.table}`);
  });

  const result = await listStudents(client, 'cashier', {
    page: 1,
    pageSize: 10,
    search: 'An',
  });

  assert.equal(result.items.length, 1);
  const cashierItem = result.items[0] as CashierStudent;
  assert.deepEqual(Object.keys(cashierItem).sort(), [
    'full_name',
    'id',
    'phone',
    'student_code',
  ]);
  assert.equal(captures.length, 1);
  assert.equal(captures[0].table, 'cashier_students');

  const orFilter = captures[0].filters.find((f) => f.method === 'or');
  assert.equal(
    String(orFilter?.args[0]),
    'student_code.ilike.%An%,full_name.ilike.%An%,phone.ilike.%An%'
  );

  // Chặn lọc ageGroup đối với Thu ngân để tránh suy luận ngày sinh
  await assert.rejects(
    () =>
      listStudents(client, 'cashier', {
        page: 1,
        pageSize: 10,
        ageGroup: 'minor',
      }),
    (err: unknown) =>
      err instanceof StudentServiceError && err.code === 'FORBIDDEN'
  );

  // Admin bị từ chối ở tầng service
  await assert.rejects(
    () => listStudents(client, 'admin', { page: 1, pageSize: 10 }),
    (err: unknown) =>
      err instanceof StudentServiceError && err.code === 'FORBIDDEN'
  );
});

test('students service: getStudentById trả chi tiết đầy đủ cho Tư vấn/Học vụ, giới hạn 4 cột cho Thu ngân và NOT_FOUND khi thiếu', async () => {
  const { client: advisorClient } = createStudentsMockClient((capture) => {
    if (capture.table === 'students') {
      return {
        data: {
          id: STUDENT_UUID_1,
          student_code: 'HV-2026-005',
          full_name: 'Võ Gia Em',
          date_of_birth: '2015-06-18',
          phone: '0912345005',
          email: null,
          created_by: ADVISOR_UUID,
          created_at: '2026-12-18T00:00:00Z',
          updated_at: '2026-12-18T00:00:00Z',
        },
      };
    }
    if (capture.table === 'guardians') {
      return {
        data: [
          {
            id: GUARDIAN_UUID_1,
            student_id: STUDENT_UUID_1,
            full_name: 'Nguyễn Thị Mai',
            relationship: 'Mẹ',
            phone: '0988111001',
            email: 'mai@example.com',
            is_active: true,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
          },
        ],
      };
    }
    if (capture.table === 'enrollments') {
      return {
        data: [
          {
            id: ENROLLMENT_UUID_1,
            class_id: CLASS_UUID_1,
            applied_fee: 3200000,
            discount_percent: 5,
            amount_due: 3040000,
            created_at: '2026-12-12T09:20:00Z',
            classes: {
              code: 'KID-ST-K01',
              start_date: '2027-01-18',
              schedule_text: 'T7 - CN',
              status: 'enrolling',
              courses: { code: 'KID-ST', name: 'Tiếng Anh Thiếu nhi Starters' },
            },
          },
        ],
      };
    }
    return { data: [] };
  });

  const detail = (await getStudentById(
    advisorClient,
    'advisor',
    STUDENT_UUID_1,
    REF_DATE
  )) as StudentDetail;
  assert.equal(detail.student_code, 'HV-2026-005');
  assert.equal(detail.is_minor, true);
  assert.equal(detail.guardians.length, 1);
  assert.equal(detail.enrollments.length, 1);
  assert.equal(detail.enrollments[0].class_code, 'KID-ST-K01');

  const { client: cashierClient, captures: cashierCaptures } =
    createStudentsMockClient((capture) => {
      if (capture.table === 'cashier_students') {
        return {
          data: {
            id: STUDENT_UUID_1,
            student_code: 'HV-2026-005',
            full_name: 'Võ Gia Em',
            phone: '0912345005',
          },
        };
      }
      throw new Error(`Thu ngân không được truy vấn ${capture.table}`);
    });

  const cashierDetail = await getStudentById(
    cashierClient,
    'cashier',
    STUDENT_UUID_1,
    REF_DATE
  );
  assert.deepEqual(Object.keys(cashierDetail).sort(), [
    'full_name',
    'id',
    'phone',
    'student_code',
  ]);
  assert.equal(cashierCaptures.length, 1);

  const { client: missingClient } = createStudentsMockClient(() => ({
    data: null,
  }));
  await assert.rejects(
    () => getStudentById(missingClient, 'advisor', STUDENT_UUID_1, REF_DATE),
    (err: unknown) =>
      err instanceof StudentServiceError && err.code === 'NOT_FOUND'
  );
});

test('students service: createStudent tự sinh mã, thử lại khi trùng mã tự sinh, báo CONFLICT khi trùng mã tay & updateStudent', async () => {
  const { client: autoCodeClient } = createStudentsMockClient((capture) => {
    if (capture.table === 'students' && capture.op === 'select') {
      return {
        data: [{ student_code: 'HV-2026-010' }, { student_code: 'HV-2026-002' }],
      };
    }
    return { data: [] };
  });
  const nextCode = await generateNextStudentCode(autoCodeClient, REF_DATE);
  assert.equal(nextCode, 'HV-2026-011');

  // Tự sinh mã và retry khi lần insert đầu gặp 23505
  let insertAttempt = 0;
  const { client: retryClient, captures: retryCaptures } =
    createStudentsMockClient((capture) => {
      if (capture.table === 'students' && capture.op === 'select') {
        return { data: [{ student_code: 'HV-2026-010' }] };
      }
      if (capture.table === 'students' && capture.op === 'insert') {
        insertAttempt += 1;
        const payload = capture.payload as Record<string, unknown>;
        if (insertAttempt === 1) {
          return { error: { code: '23505', message: 'duplicate' } };
        }
        return {
          data: {
            id: STUDENT_UUID_1,
            student_code: payload.student_code,
            full_name: payload.full_name,
            date_of_birth: payload.date_of_birth,
            phone: payload.phone,
            email: payload.email,
            created_by: payload.created_by,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
          },
        };
      }
      return { data: null };
    });

  const createdAuto = await createStudent(
    retryClient,
    {
      studentCode: null,
      fullName: 'Đỗ Bảo Ngọc',
      dateOfBirth: '2014-06-22',
      phone: '0912345011',
      email: null,
    },
    ADVISOR_UUID,
    REF_DATE
  );
  assert.equal(createdAuto.student_code, 'HV-2026-012');
  assert.equal(createdAuto.created_by, ADVISOR_UUID);
  assert.equal(
    retryCaptures.filter((c) => c.op === 'insert').length,
    2
  );

  // Trùng mã nhập tay -> CONFLICT ngay ở field student_code
  const { client: dupClient } = createStudentsMockClient(() => ({
    error: { code: '23505', message: 'duplicate key' },
  }));
  await assert.rejects(
    () =>
      createStudent(
        dupClient,
        {
          studentCode: 'HV-2026-001',
          fullName: 'Trùng Mã',
          dateOfBirth: '2005-01-01',
          phone: null,
          email: null,
        },
        ADVISOR_UUID,
        REF_DATE
      ),
    (err: unknown) =>
      err instanceof StudentServiceError &&
      err.code === 'CONFLICT' &&
      err.field === 'student_code'
  );

  // updateStudent thành công & không ghi đè created_by
  const { client: updateClient, captures: updateCaptures } =
    createStudentsMockClient((capture) => {
      if (capture.table === 'students' && capture.op === 'update') {
        const payload = capture.payload as Record<string, unknown>;
        return {
          data: {
            id: STUDENT_UUID_1,
            student_code: 'HV-2026-001',
            full_name: payload.full_name ?? 'Nguyễn Văn An',
            date_of_birth: '2001-05-14',
            phone: payload.phone ?? '0912345999',
            email: 'an.new@example.com',
            created_by: ADVISOR_UUID,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T01:00:00Z',
          },
        };
      }
      return { data: null };
    });

  const updated = await updateStudent(updateClient, STUDENT_UUID_1, {
    phone: '0912345999',
    email: 'an.new@example.com',
  });
  assert.equal(updated.phone, '0912345999');
  const updatePayload = updateCaptures[0]?.payload as Record<string, unknown>;
  assert.equal('created_by' in updatePayload, false);

  const { client: missingUpdateClient } = createStudentsMockClient(() => ({
    data: null,
  }));
  await assert.rejects(
    () =>
      updateStudent(missingUpdateClient, STUDENT_UUID_1, {
        phone: '0912345999',
      }),
    (err: unknown) =>
      err instanceof StudentServiceError && err.code === 'NOT_FOUND'
  );
});

// ---------------------------------------------------------------------------
// 3. Kiểm tra hợp đồng tĩnh cho GL-37 & giữ nguyên placeholder GL-38
// ---------------------------------------------------------------------------

test('GL-37 hợp đồng tĩnh: 2 API routes hoàn thiện không có DELETE, giữ nguyên GL-38 guardians, service sạch, page /students nối UI', () => {
  const routeChecks = [
    {
      file: 'src/app/api/students/route.ts',
      readMatrix: 'API_ROLE_MATRIX.studentsRead',
      writeMatrix: 'API_ROLE_MATRIX.studentsWrite',
    },
    {
      file: 'src/app/api/students/[id]/route.ts',
      readMatrix: 'API_ROLE_MATRIX.studentsRead',
      writeMatrix: 'API_ROLE_MATRIX.studentsWrite',
    },
  ];

  for (const check of routeChecks) {
    const content = fs.readFileSync(path.join(ROOT_DIR, check.file), 'utf8');
    assert.ok(
      content.includes(check.readMatrix),
      `${check.file} thiếu ${check.readMatrix}`
    );
    assert.ok(
      content.includes(check.writeMatrix),
      `${check.file} thiếu ${check.writeMatrix}`
    );
    assert.equal(
      content.includes('apiNotImplemented'),
      false,
      `${check.file} vẫn còn apiNotImplemented`
    );
    assert.equal(
      /export\s+async\s+function\s+DELETE\b/.test(content),
      false,
      `${check.file} không được phép có DELETE`
    );
  }

  const serviceContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/services/students.service.ts'),
    'utf8'
  );
  assert.equal(serviceContent.includes('@/lib/supabase/admin'), false);
  assert.ok(serviceContent.includes("from('cashier_students')"));

  const studentsPageContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/students/page.tsx'),
    'utf8'
  );
  assert.ok(studentsPageContent.includes('StudentsWorkspace'));
  assert.equal(studentsPageContent.includes('Placeholder'), false);

  // Bảo đảm route guardians (thuộc GL-38) vẫn giữ nguyên guard cho tests/auth-rls.test.ts
  const guardiansRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/students/[id]/guardians/route.ts'),
    'utf8'
  );
  assert.ok(guardiansRoute.includes('API_ROLE_MATRIX.guardiansRead'));
  assert.ok(guardiansRoute.includes('API_ROLE_MATRIX.guardiansWrite'));
});
