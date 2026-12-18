import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ClassServiceError,
  canTransitionClassStatus,
  createClass,
  getAllowedNextClassStatuses,
  getClassById,
  listClasses,
  mapClassDbError,
  normalizeClassEnrollmentRow,
  normalizeClassSeatRow,
  parseClassStatusFilter,
  transitionClassStatus,
  updateClass,
  validateClassStatusTransition,
  validateCreateClassPayload,
  validateTransitionClassStatusPayload,
  validateUpdateClassPayload,
} from '@/services/classes.service';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const COURSE_UUID_1 = '20000000-0000-4000-8000-000000000001';
const COURSE_UUID_2 = '20000000-0000-4000-8000-000000000002';
const TEACHER_UUID_1 = '30000000-0000-4000-8000-000000000001';
const CLASS_UUID_1 = '40000000-0000-4000-8000-000000000001';
const STUDENT_UUID_1 = '50000000-0000-4000-8000-000000000001';
const ENROLLMENT_UUID_1 = '70000000-0000-4000-8000-000000000001';
const ACADEMIC_UUID = '00000000-0000-4000-8000-000000000002';

interface MockQueryCapture {
  table: string;
  op: 'select' | 'insert' | 'update';
  filters: Array<{ method: string; args: unknown[] }>;
  payload?: unknown;
}

function createClassesMockClient(
  handler: (capture: MockQueryCapture) => {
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

      const resultProxy = () => handler(capture);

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
        is(col: string, val: unknown) {
          capture.filters.push({ method: 'is', args: [col, val] });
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
// 1. Unit test kiểm tra đầu vào & bộ lọc trạng thái
// ---------------------------------------------------------------------------

test('validators: validateCreateClassPayload chuẩn hóa mã lớp, kiểm tra ngày/sĩ số và ép trạng thái preparing', () => {
  assert.equal(validateCreateClassPayload(null).ok, false);
  assert.equal(validateCreateClassPayload([]).ok, false);

  const badCode = validateCreateClassPayload({
    code: 'ielts fnd',
    course_id: COURSE_UUID_1,
    start_date: '2027-02-01',
    max_students: 15,
  });
  assert.equal(badCode.ok, false);
  if (!badCode.ok) {
    assert.equal(badCode.field, 'code');
  }

  const badCourse = validateCreateClassPayload({
    code: 'IELTS-01',
    course_id: 'not-a-uuid',
    start_date: '2027-02-01',
    max_students: 15,
  });
  assert.equal(badCourse.ok, false);
  if (!badCourse.ok) {
    assert.equal(badCourse.field, 'course_id');
  }

  const badDate = validateCreateClassPayload({
    code: 'IELTS-01',
    course_id: COURSE_UUID_1,
    start_date: '2027-02-29',
    max_students: 15,
  });
  assert.equal(badDate.ok, false);
  if (!badDate.ok) {
    assert.equal(badDate.field, 'start_date');
  }

  const badMaxStudents = validateCreateClassPayload({
    code: 'IELTS-01',
    course_id: COURSE_UUID_1,
    start_date: '2027-02-01',
    max_students: 0,
  });
  assert.equal(badMaxStudents.ok, false);
  if (!badMaxStudents.ok) {
    assert.equal(badMaxStudents.field, 'max_students');
  }

  const nonPreparingStatus = validateCreateClassPayload({
    code: 'IELTS-01',
    course_id: COURSE_UUID_1,
    start_date: '2027-02-01',
    max_students: 15,
    status: 'enrolling',
  });
  assert.equal(nonPreparingStatus.ok, false);
  if (!nonPreparingStatus.ok) {
    assert.equal(nonPreparingStatus.field, 'status');
  }

  const validMinimal = validateCreateClassPayload({
    code: '  ielts-fnd-k02 ',
    courseId: COURSE_UUID_1,
    teacherId: '',
    startDate: '2027-02-01',
    maxStudents: '18',
    scheduleText: '   ',
  });
  assert.deepEqual(validMinimal, {
    ok: true,
    data: {
      code: 'IELTS-FND-K02',
      courseId: COURSE_UUID_1,
      teacherId: null,
      startDate: '2027-02-01',
      maxStudents: 18,
      scheduleText: null,
    },
  });
});

test('validators: validateUpdateClassPayload, validateTransitionClassStatusPayload & parseClassStatusFilter', () => {
  assert.equal(validateUpdateClassPayload(null).ok, false);
  assert.equal(validateUpdateClassPayload({}).ok, false);

  const validPatch = validateUpdateClassPayload({
    teacher_id: null,
    max_students: 20,
    schedule_text: ' T2, T4 (18:30 - 20:00) ',
    status: 'enrolling',
  });
  assert.deepEqual(validPatch, {
    ok: true,
    data: {
      teacherId: null,
      maxStudents: 20,
      scheduleText: 'T2, T4 (18:30 - 20:00)',
      status: 'enrolling',
    },
  });

  const badStatusPayload = validateTransitionClassStatusPayload({
    status: 'unknown',
  });
  assert.equal(badStatusPayload.ok, false);

  const validTransition = validateTransitionClassStatusPayload({
    targetStatus: 'enrolling',
    teacherId: TEACHER_UUID_1,
  });
  assert.deepEqual(validTransition, {
    ok: true,
    data: {
      status: 'enrolling',
      teacherId: TEACHER_UUID_1,
    },
  });

  assert.deepEqual(parseClassStatusFilter(null), { ok: true, value: undefined });
  assert.deepEqual(parseClassStatusFilter('all'), { ok: true, value: undefined });
  assert.deepEqual(parseClassStatusFilter('ENROLLING'), {
    ok: true,
    value: 'enrolling',
  });
  assert.deepEqual(parseClassStatusFilter('invalid'), { ok: false });
});

// ---------------------------------------------------------------------------
// 2. Quy tắc chuyển trạng thái lớp bảng 2.5.1, BR04, UC05 A1–A3 & ánh xạ lỗi
// ---------------------------------------------------------------------------

test('status transitions: đúng bảng 2.5.1, BR04 (TEACHER_REQUIRED) & UC05 A2/A3', () => {
  assert.deepEqual(getAllowedNextClassStatuses('preparing'), [
    'enrolling',
    'cancelled',
  ]);
  assert.deepEqual(getAllowedNextClassStatuses('enrolling'), [
    'in_progress',
    'cancelled',
  ]);
  assert.deepEqual(getAllowedNextClassStatuses('in_progress'), ['completed']);
  assert.deepEqual(getAllowedNextClassStatuses('completed'), []);
  assert.deepEqual(getAllowedNextClassStatuses('cancelled'), []);

  assert.equal(canTransitionClassStatus('preparing', 'enrolling'), true);
  assert.equal(canTransitionClassStatus('preparing', 'in_progress'), false);
  assert.equal(canTransitionClassStatus('completed', 'enrolling'), false);

  // A1 / BR04: mở tuyển sinh khi chưa có giáo viên -> TEACHER_REQUIRED
  const missingTeacher = validateClassStatusTransition({
    currentStatus: 'preparing',
    targetStatus: 'enrolling',
    teacherId: null,
    enrolledCount: 0,
  });
  assert.equal(missingTeacher.ok, false);
  if (!missingTeacher.ok) {
    assert.equal(missingTeacher.code, 'TEACHER_REQUIRED');
    assert.equal(missingTeacher.field, 'teacher_id');
  }

  // A2: chuyển sai bảng 2.5.1 -> nêu rõ các trạng thái được phép
  const invalidTransition = validateClassStatusTransition({
    currentStatus: 'preparing',
    targetStatus: 'in_progress',
    teacherId: TEACHER_UUID_1,
    enrolledCount: 0,
  });
  assert.equal(invalidTransition.ok, false);
  if (!invalidTransition.ok) {
    assert.equal(invalidTransition.code, 'INVALID_STATUS_TRANSITION');
    assert.match(invalidTransition.message ?? '', /Đang tuyển sinh/);
    assert.match(invalidTransition.message ?? '', /Đã hủy/);
  }

  // A3: hủy lớp đang tuyển sinh đã có đăng ký -> CLASS_HAS_ENROLLMENTS
  const cancelEnrolled = validateClassStatusTransition({
    currentStatus: 'enrolling',
    targetStatus: 'cancelled',
    teacherId: TEACHER_UUID_1,
    enrolledCount: 2,
  });
  assert.equal(cancelEnrolled.ok, false);
  if (!cancelEnrolled.ok) {
    assert.equal(cancelEnrolled.code, 'CLASS_HAS_ENROLLMENTS');
  }

  // Hủy lớp đang tuyển sinh khi chưa có đăng ký -> hợp lệ
  assert.deepEqual(
    validateClassStatusTransition({
      currentStatus: 'enrolling',
      targetStatus: 'cancelled',
      teacherId: TEACHER_UUID_1,
      enrolledCount: 0,
    }),
    { ok: true, data: 'cancelled' }
  );

  // Đóng từ trạng thái kết thúc
  const fromCompleted = validateClassStatusTransition({
    currentStatus: 'completed',
    targetStatus: 'cancelled',
    teacherId: TEACHER_UUID_1,
    enrolledCount: 5,
  });
  assert.equal(fromCompleted.ok, false);
  if (!fromCompleted.ok) {
    assert.equal(fromCompleted.code, 'INVALID_STATUS_TRANSITION');
  }
});

test('helpers: mapClassDbError & normalizers', () => {
  assert.equal(
    mapClassDbError({ code: 'P0001', message: 'TEACHER_REQUIRED' }).code,
    'TEACHER_REQUIRED'
  );
  assert.equal(
    mapClassDbError({ code: 'P0001', message: 'INVALID_STATUS_TRANSITION' })
      .code,
    'INVALID_STATUS_TRANSITION'
  );
  assert.equal(
    mapClassDbError({ code: 'P0001', message: 'CLASS_HAS_ENROLLMENTS' }).code,
    'CLASS_HAS_ENROLLMENTS'
  );
  assert.equal(
    mapClassDbError({
      code: 'P0001',
      message: 'MAX_STUDENTS_BELOW_ENROLLED',
    }).code,
    'MAX_STUDENTS_BELOW_ENROLLED'
  );
  assert.equal(mapClassDbError({ code: '23505' }).code, 'CONFLICT');
  assert.equal(
    mapClassDbError({ code: '23503', message: 'course_id' }).code,
    'NOT_FOUND'
  );
  assert.equal(
    mapClassDbError({
      code: '23514',
      message: 'classes_teacher_required_when_active',
    }).code,
    'TEACHER_REQUIRED'
  );
  assert.equal(mapClassDbError({ code: '42501' }).code, 'FORBIDDEN');
  assert.equal(mapClassDbError({ code: 'PGRST116' }).code, 'NOT_FOUND');

  const seat = normalizeClassSeatRow({
    class_id: CLASS_UUID_1,
    code: 'IELTS-FND-K01',
    course_id: COURSE_UUID_1,
    teacher_id: TEACHER_UUID_1,
    start_date: '2027-01-12',
    max_students: '12',
    schedule_text: 'T3, T5, T7',
    status: 'enrolling',
    enrolled_count: '5',
    remaining_seats: '7',
  });
  assert.equal(seat.enrolled_count, 5);
  assert.equal(seat.remaining_seats, 7);

  const enr = normalizeClassEnrollmentRow({
    id: ENROLLMENT_UUID_1,
    student_id: STUDENT_UUID_1,
    applied_fee: '6000000',
    discount_percent: '10',
    amount_due: '5400000',
    created_at: '2026-12-18T00:00:00Z',
    students: { student_code: 'HV-2026-001', full_name: 'Nguyễn Văn An' },
  });
  assert.equal(enr.student_code, 'HV-2026-001');
  assert.equal(enr.amount_due, 5400000);
});

// ---------------------------------------------------------------------------
// 3. Unit test service (class_seats, RLS Admin, tạo/cập nhật/chuyển trạng thái)
// ---------------------------------------------------------------------------

test('classes service: listClasses đọc class_seats, gộp batch courses/teachers & không chạm enrollments', async () => {
  const { client, captures } = createClassesMockClient((capture) => {
    if (capture.table === 'courses') {
      return {
        data: [
          {
            id: COURSE_UUID_1,
            code: 'IELTS-FND',
            name: 'IELTS Foundation 5.0+',
            level: 'Foundation',
            duration_weeks: 12,
            list_price: 6000000,
            is_active: true,
            programs: { name: 'Luyện thi IELTS' },
          },
        ],
      };
    }

    if (capture.table === 'class_seats') {
      return {
        count: 1,
        data: [
          {
            class_id: CLASS_UUID_1,
            code: 'IELTS-FND-K01',
            course_id: COURSE_UUID_1,
            teacher_id: TEACHER_UUID_1,
            start_date: '2027-01-12',
            max_students: 12,
            schedule_text: 'T3, T5, T7 · 18:30',
            status: 'enrolling',
            enrolled_count: 12,
            remaining_seats: 0,
          },
        ],
      };
    }

    if (capture.table === 'teachers') {
      return {
        data: [
          {
            id: TEACHER_UUID_1,
            full_name: 'Nguyễn Minh Anh',
            phone: '0901112201',
            email: 'minhanh@globallink.edu.vn',
            expertise: 'IELTS Academic 8.5',
            is_active: true,
          },
        ],
      };
    }

    return { data: [] };
  });

  const result = await listClasses(client, {
    page: 1,
    pageSize: 10,
    search: 'IELTS,(FND)%_',
    status: 'enrolling',
  });

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, CLASS_UUID_1);
  assert.equal(result.items[0].course_name, 'IELTS Foundation 5.0+');
  assert.equal(result.items[0].teacher_name, 'Nguyễn Minh Anh');
  assert.equal(result.items[0].is_full, true);
  assert.deepEqual(result.items[0].allowed_next_statuses, [
    'in_progress',
    'cancelled',
  ]);

  assert.equal(
    captures.some((c) => c.table === 'enrollments'),
    false,
    'listClasses không được phép truy vấn bảng enrollments'
  );
  assert.equal(
    captures.some((c) => c.table === 'class_seats'),
    true
  );
});

test('classes service: getClassById bảo vệ RLS Admin (không truy vấn enrollments) & ném NOT_FOUND', async () => {
  const { client: adminClient, captures: adminCaptures } =
    createClassesMockClient((capture) => {
      if (capture.table === 'class_seats') {
        return {
          data: {
            class_id: CLASS_UUID_1,
            code: 'IELTS-FND-K01',
            course_id: COURSE_UUID_1,
            teacher_id: TEACHER_UUID_1,
            start_date: '2027-01-12',
            max_students: 12,
            schedule_text: 'T3, T5, T7',
            status: 'enrolling',
            enrolled_count: 2,
            remaining_seats: 10,
          },
        };
      }
      if (capture.table === 'classes') {
        return {
          data: {
            id: CLASS_UUID_1,
            created_by: ACADEMIC_UUID,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
          },
        };
      }
      if (capture.table === 'courses') {
        return {
          data: {
            id: COURSE_UUID_1,
            code: 'IELTS-FND',
            name: 'IELTS Foundation',
            level: 'Foundation',
            duration_weeks: 12,
            list_price: 6000000,
            is_active: true,
            programs: { name: 'Luyện thi IELTS' },
          },
        };
      }
      if (capture.table === 'teachers') {
        return {
          data: {
            id: TEACHER_UUID_1,
            full_name: 'Nguyễn Minh Anh',
            phone: '0901112201',
            email: null,
            expertise: 'IELTS 8.5',
            is_active: true,
          },
        };
      }
      return { data: [] };
    });

  const adminDetail = await getClassById(adminClient, CLASS_UUID_1, {
    includeEnrollments: false,
  });
  assert.equal(adminDetail.enrollments, null);
  assert.equal(adminDetail.enrolled_count, 2);
  assert.equal(
    adminCaptures.some((c) => c.table === 'enrollments'),
    false
  );

  const { client: missingClient } = createClassesMockClient(() => ({
    data: null,
  }));
  await assert.rejects(
    () => getClassById(missingClient, CLASS_UUID_1),
    (err: unknown) =>
      err instanceof ClassServiceError && err.code === 'NOT_FOUND'
  );
});

test('classes service: createClass kiểm tra khóa học/giáo viên hoạt động & updateClass/transitionClassStatus thực thi BR04–BR06', async () => {
  // Khóa học đã ngừng hoạt động -> từ chối
  const { client: inactiveCourseClient } = createClassesMockClient((capture) => {
    if (capture.table === 'courses') {
      return {
        data: {
          id: COURSE_UUID_1,
          code: 'OLD',
          name: 'Legacy Course',
          level: 'Basic',
          duration_weeks: 8,
          list_price: 3000000,
          is_active: false,
          programs: { name: 'IELTS' },
        },
      };
    }
    return { data: null };
  });

  await assert.rejects(
    () =>
      createClass(
        inactiveCourseClient,
        {
          code: 'IELTS-NEW',
          courseId: COURSE_UUID_1,
          teacherId: null,
          startDate: '2027-02-01',
          maxStudents: 15,
          scheduleText: null,
        },
        ACADEMIC_UUID
      ),
    (err: unknown) =>
      err instanceof ClassServiceError &&
      err.code === 'VALIDATION_ERROR' &&
      err.field === 'course_id'
  );

  // Tạo lớp hợp lệ -> status preparing
  const { client: createOkClient, captures: createCaptures } =
    createClassesMockClient((capture) => {
      if (capture.table === 'courses') {
        return {
          data: {
            id: COURSE_UUID_1,
            code: 'IELTS-FND',
            name: 'IELTS Foundation',
            level: 'Foundation',
            duration_weeks: 12,
            list_price: 6000000,
            is_active: true,
            programs: { name: 'Luyện thi IELTS' },
          },
        };
      }
      if (capture.table === 'classes' && capture.op === 'insert') {
        return { data: { id: CLASS_UUID_1 } };
      }
      if (capture.table === 'class_seats') {
        return {
          data: {
            class_id: CLASS_UUID_1,
            code: 'IELTS-FND-K02',
            course_id: COURSE_UUID_1,
            teacher_id: null,
            start_date: '2027-02-01',
            max_students: 15,
            schedule_text: 'T2, T4 · 19:00',
            status: 'preparing',
            enrolled_count: 0,
            remaining_seats: 15,
          },
        };
      }
      if (capture.table === 'classes' && capture.op === 'select') {
        return {
          data: {
            id: CLASS_UUID_1,
            created_by: ACADEMIC_UUID,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
          },
        };
      }
      return { data: [] };
    });

  const created = await createClass(
    createOkClient,
    {
      code: 'IELTS-FND-K02',
      courseId: COURSE_UUID_1,
      teacherId: null,
      startDate: '2027-02-01',
      maxStudents: 15,
      scheduleText: 'T2, T4 · 19:00',
    },
    ACADEMIC_UUID
  );
  assert.equal(created.status, 'preparing');
  assert.equal(created.enrolled_count, 0);
  const insertCall = createCaptures.find(
    (c) => c.table === 'classes' && c.op === 'insert'
  );
  assert.equal(
    (insertCall?.payload as Record<string, unknown>)?.status,
    'preparing'
  );

  // updateClass: từ chối giảm max_students nhỏ hơn enrolled_count, từ chối đổi khóa học khi đang tuyển sinh
  const { client: enrolledClassClient } = createClassesMockClient((capture) => {
    if (capture.table === 'class_seats') {
      return {
        data: {
          class_id: CLASS_UUID_1,
          code: 'IELTS-FND-K01',
          course_id: COURSE_UUID_1,
          teacher_id: TEACHER_UUID_1,
          start_date: '2027-01-12',
          max_students: 12,
          schedule_text: null,
          status: 'enrolling',
          enrolled_count: 5,
          remaining_seats: 7,
        },
      };
    }
    return { data: [] };
  });

  await assert.rejects(
    () =>
      updateClass(enrolledClassClient, CLASS_UUID_1, {
        maxStudents: 4,
      }),
    (err: unknown) =>
      err instanceof ClassServiceError &&
      err.code === 'MAX_STUDENTS_BELOW_ENROLLED'
  );

  await assert.rejects(
    () =>
      updateClass(enrolledClassClient, CLASS_UUID_1, {
        courseId: COURSE_UUID_2,
      }),
    (err: unknown) =>
      err instanceof ClassServiceError && err.code === 'CONFLICT'
  );

  await assert.rejects(
    () =>
      updateClass(enrolledClassClient, CLASS_UUID_1, {
        teacherId: null,
      }),
    (err: unknown) =>
      err instanceof ClassServiceError && err.code === 'TEACHER_REQUIRED'
  );

  // transitionClassStatus: chuyển hợp lệ sang in_progress
  let currentStatus = 'enrolling';
  const { client: transitionClient } = createClassesMockClient((capture) => {
    if (capture.table === 'class_seats') {
      return {
        data: {
          class_id: CLASS_UUID_1,
          code: 'IELTS-FND-K01',
          course_id: COURSE_UUID_1,
          teacher_id: TEACHER_UUID_1,
          start_date: '2027-01-12',
          max_students: 12,
          schedule_text: null,
          status: currentStatus,
          enrolled_count: 5,
          remaining_seats: 7,
        },
      };
    }
    if (capture.table === 'classes' && capture.op === 'update') {
      currentStatus = String(
        (capture.payload as Record<string, unknown>).status ?? currentStatus
      );
      return { data: { id: CLASS_UUID_1 } };
    }
    if (capture.table === 'classes' && capture.op === 'select') {
      return {
        data: {
          id: CLASS_UUID_1,
          created_by: ACADEMIC_UUID,
          created_at: '2026-12-18T00:00:00Z',
          updated_at: '2026-12-18T00:00:00Z',
        },
      };
    }
    if (capture.table === 'courses') {
      return {
        data: {
          id: COURSE_UUID_1,
          code: 'IELTS-FND',
          name: 'IELTS Foundation',
          level: 'Foundation',
          duration_weeks: 12,
          list_price: 6000000,
          is_active: true,
          programs: { name: 'Luyện thi IELTS' },
        },
      };
    }
    if (capture.table === 'teachers') {
      return {
        data: {
          id: TEACHER_UUID_1,
          full_name: 'Nguyễn Minh Anh',
          phone: null,
          email: null,
          expertise: null,
          is_active: true,
        },
      };
    }
    return { data: [] };
  });

  const transitioned = await transitionClassStatus(
    transitionClient,
    CLASS_UUID_1,
    { status: 'in_progress' }
  );
  assert.equal(transitioned.status, 'in_progress');
  assert.deepEqual(transitioned.allowed_next_statuses, ['completed']);
});

// ---------------------------------------------------------------------------
// 4. Kiểm tra hợp đồng tĩnh cho routes, service và trang /classes (GL-36)
// ---------------------------------------------------------------------------

test('GL-36 hợp đồng tĩnh: 3 API routes hoàn thiện không có DELETE, service sạch, page /classes nối UI', () => {
  const routeChecks = [
    {
      file: 'src/app/api/classes/route.ts',
      matrices: ['API_ROLE_MATRIX.catalogRead', 'API_ROLE_MATRIX.catalogWrite'],
    },
    {
      file: 'src/app/api/classes/[id]/route.ts',
      matrices: ['API_ROLE_MATRIX.catalogRead', 'API_ROLE_MATRIX.catalogWrite'],
    },
    {
      file: 'src/app/api/classes/[id]/status/route.ts',
      matrices: ['API_ROLE_MATRIX.catalogWrite'],
    },
  ];

  for (const check of routeChecks) {
    const content = fs.readFileSync(path.join(ROOT_DIR, check.file), 'utf8');
    for (const matrix of check.matrices) {
      assert.ok(content.includes(matrix), `${check.file} thiếu ${matrix}`);
    }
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
    path.join(ROOT_DIR, 'src/services/classes.service.ts'),
    'utf8'
  );
  assert.equal(serviceContent.includes('@/lib/supabase/admin'), false);
  assert.ok(serviceContent.includes("from('class_seats')"));

  const classesPageContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/classes/page.tsx'),
    'utf8'
  );
  assert.ok(classesPageContent.includes('ClassesWorkspace'));
  assert.equal(classesPageContent.includes('Placeholder'), false);
  assert.equal(classesPageContent.includes('Giảng viên'), false);
});
