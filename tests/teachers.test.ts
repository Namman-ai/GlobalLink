import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  TeacherServiceError,
  createTeacher,
  getTeacherById,
  listTeachers,
  mapTeacherDbError,
  normalizeAssignedClassRow,
  normalizeTeacherRow,
  updateTeacher,
  validateCreateTeacherPayload,
  validateUpdateTeacherPayload,
} from '@/services/teachers.service';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const TEACHER_UUID_1 = '30000000-0000-4000-8000-000000000001';
const TEACHER_UUID_2 = '30000000-0000-4000-8000-000000000002';
const COURSE_UUID = '20000000-0000-4000-8000-000000000001';
const CLASS_UUID_1 = '40000000-0000-4000-8000-000000000001';
const CLASS_UUID_2 = '40000000-0000-4000-8000-000000000002';

interface MockQueryCapture {
  table: string;
  op: 'select' | 'insert' | 'update';
  filters: Array<{ method: string; args: unknown[] }>;
  payload?: unknown;
}

function createTeachersMockClient(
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
// 1. Unit test kiểm tra đầu vào, chuẩn hóa & ánh xạ lỗi
// ---------------------------------------------------------------------------

test('validators: validateCreateTeacherPayload kiểm tra đủ trường và chuẩn hóa giá trị', () => {
  assert.equal(validateCreateTeacherPayload(null).ok, false);
  assert.equal(validateCreateTeacherPayload([]).ok, false);

  const missingName = validateCreateTeacherPayload({ full_name: '   ' });
  assert.equal(missingName.ok, false);
  if (!missingName.ok) {
    assert.equal(missingName.field, 'full_name');
  }

  const badPhoneChars = validateCreateTeacherPayload({
    full_name: 'Đỗ Ngọc Lan',
    phone: '090abc1234',
  });
  assert.equal(badPhoneChars.ok, false);
  if (!badPhoneChars.ok) {
    assert.equal(badPhoneChars.field, 'phone');
  }

  const shortPhone = validateCreateTeacherPayload({
    full_name: 'Đỗ Ngọc Lan',
    phone: '090123',
  });
  assert.equal(shortPhone.ok, false);
  if (!shortPhone.ok) {
    assert.equal(shortPhone.field, 'phone');
  }

  const badEmail = validateCreateTeacherPayload({
    full_name: 'Đỗ Ngọc Lan',
    email: 'ngoclan@',
  });
  assert.equal(badEmail.ok, false);
  if (!badEmail.ok) {
    assert.equal(badEmail.field, 'email');
    assert.match(badEmail.message ?? '', /ngoclan@example\.com/);
  }

  const badActive = validateCreateTeacherPayload({
    full_name: 'Đỗ Ngọc Lan',
    is_active: 'true',
  });
  assert.equal(badActive.ok, false);
  if (!badActive.ok) {
    assert.equal(badActive.field, 'is_active');
  }

  const validMinimal = validateCreateTeacherPayload({
    fullName: '  Nguyễn Minh Anh  ',
    phone: '   ',
    email: '',
    expertise: null,
  });
  assert.deepEqual(validMinimal, {
    ok: true,
    data: {
      fullName: 'Nguyễn Minh Anh',
      phone: null,
      email: null,
      expertise: null,
      isActive: true,
    },
  });

  const validFull = validateCreateTeacherPayload({
    full_name: '  Đỗ Ngọc Lan  ',
    phone: ' 0901 112 207 ',
    email: '  NgocLan@Example.COM  ',
    expertise: '  IELTS Academic 8.5  ',
    is_active: false,
  });
  assert.deepEqual(validFull, {
    ok: true,
    data: {
      fullName: 'Đỗ Ngọc Lan',
      phone: '0901 112 207',
      email: 'ngoclan@example.com',
      expertise: 'IELTS Academic 8.5',
      isActive: false,
    },
  });
});

test('validators: validateUpdateTeacherPayload hỗ trợ cập nhật từng phần và từ chối rỗng', () => {
  assert.equal(validateUpdateTeacherPayload(null).ok, false);
  assert.equal(validateUpdateTeacherPayload({}).ok, false);

  const invalidEmailPatch = validateUpdateTeacherPayload({
    email: 'khong-hop-le',
  });
  assert.equal(invalidEmailPatch.ok, false);
  if (!invalidEmailPatch.ok) {
    assert.equal(invalidEmailPatch.field, 'email');
  }

  const validPatch = validateUpdateTeacherPayload({
    phone: '',
    email: '  LAN.DO@example.com ',
    isActive: false,
  });
  assert.deepEqual(validPatch, {
    ok: true,
    data: {
      phone: null,
      email: 'lan.do@example.com',
      isActive: false,
    },
  });
});

test('helpers: mapTeacherDbError & row normalizers', () => {
  assert.equal(mapTeacherDbError({ code: '42501' }).code, 'FORBIDDEN');
  assert.equal(mapTeacherDbError({ code: '23505' }).code, 'CONFLICT');
  assert.equal(mapTeacherDbError({ code: '22P02' }).code, 'VALIDATION_ERROR');
  assert.equal(mapTeacherDbError({ code: '23514' }).code, 'VALIDATION_ERROR');
  assert.equal(mapTeacherDbError({ code: 'PGRST116' }).code, 'NOT_FOUND');
  assert.equal(mapTeacherDbError({ code: 'UNKNOWN' }).code, 'INTERNAL_ERROR');

  const teacher = normalizeTeacherRow({
    id: TEACHER_UUID_1,
    full_name: 'Nguyễn Minh Anh',
    phone: '0901112201',
    email: 'minhanh.gv@globallink.edu.vn',
    expertise: 'IELTS Academic 8.5',
    is_active: true,
    created_at: '2026-12-18T00:00:00Z',
    updated_at: '2026-12-18T00:00:00Z',
  });
  assert.equal(teacher.full_name, 'Nguyễn Minh Anh');
  assert.equal(teacher.expertise, 'IELTS Academic 8.5');

  const assignedClass = normalizeAssignedClassRow({
    id: CLASS_UUID_1,
    code: 'IELTS-04',
    course_id: COURSE_UUID,
    start_date: '2027-01-10',
    max_students: '15',
    schedule_text: 'T2, T4 · 19:00–20:30',
    status: 'enrolling',
    courses: { code: 'IELTS-INT', name: 'IELTS Intermediate' },
  });
  assert.equal(assignedClass.max_students, 15);
  assert.equal(assignedClass.course_code, 'IELTS-INT');
  assert.equal(assignedClass.course_name, 'IELTS Intermediate');
  assert.equal(assignedClass.status, 'enrolling');

  assert.throws(
    () => normalizeTeacherRow({ id: 123 }),
    (err: unknown) =>
      err instanceof TeacherServiceError && err.code === 'INTERNAL_ERROR'
  );
  assert.throws(
    () =>
      normalizeAssignedClassRow({
        id: CLASS_UUID_1,
        code: 'L01',
        course_id: COURSE_UUID,
        start_date: '2027-01-10',
        max_students: 10,
        status: 'invalid_status',
      }),
    (err: unknown) =>
      err instanceof TeacherServiceError && err.code === 'INTERNAL_ERROR'
  );
});

// ---------------------------------------------------------------------------
// 2. Unit test các hàm service (mock SupabaseClient)
// ---------------------------------------------------------------------------

test('teachers service: listTeachers lọc an toàn, đếm lớp phụ trách theo batch & phân trang', async () => {
  const { client, captures } = createTeachersMockClient((capture) => {
    if (capture.table === 'teachers') {
      return {
        count: 2,
        data: [
          {
            id: TEACHER_UUID_1,
            full_name: 'Nguyễn Minh Anh',
            phone: '0901112201',
            email: 'minhanh@globallink.edu.vn',
            expertise: 'IELTS Academic 8.5',
            is_active: true,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
          },
          {
            id: TEACHER_UUID_2,
            full_name: 'Phạm Văn Tùng',
            phone: '0901112206',
            email: null,
            expertise: 'TOEIC',
            is_active: false,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
          },
        ],
      };
    }

    if (capture.table === 'classes') {
      return {
        data: [
          { teacher_id: TEACHER_UUID_1, status: 'enrolling' },
          { teacher_id: TEACHER_UUID_1, status: 'in_progress' },
          { teacher_id: TEACHER_UUID_1, status: 'completed' },
          { teacher_id: TEACHER_UUID_2, status: 'cancelled' },
        ],
      };
    }

    return { data: [] };
  });

  const result = await listTeachers(client, {
    page: 1,
    pageSize: 10,
    search: 'Minh,(Anh)%_',
    isActive: true,
  });

  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].active_class_count, 2);
  assert.equal(result.items[0].total_class_count, 3);
  assert.equal(result.items[1].active_class_count, 0);
  assert.equal(result.items[1].total_class_count, 1);
  assert.deepEqual(result.pagination, {
    page: 1,
    pageSize: 10,
    total: 2,
    totalPages: 1,
  });

  const teacherQuery = captures.find((c) => c.table === 'teachers');
  assert.ok(teacherQuery);
  const orFilter = teacherQuery.filters.find((f) => f.method === 'or');
  assert.ok(orFilter);
  assert.equal(
    String(orFilter.args[0]),
    'full_name.ilike.%Minh Anh%,phone.ilike.%Minh Anh%,email.ilike.%Minh Anh%,expertise.ilike.%Minh Anh%'
  );
});

test('teachers service: getTeacherById trả chi tiết kèm lớp phụ trách và ném NOT_FOUND khi thiếu', async () => {
  const { client } = createTeachersMockClient((capture) => {
    if (capture.table === 'teachers') {
      return {
        data: {
          id: TEACHER_UUID_1,
          full_name: 'Lê Hà My',
          phone: '0901112203',
          email: 'lehamy@example.com',
          expertise: 'IELTS & Kids',
          is_active: true,
          created_at: '2026-12-18T00:00:00Z',
          updated_at: '2026-12-18T00:00:00Z',
        },
      };
    }

    if (capture.table === 'classes') {
      return {
        data: [
          {
            id: CLASS_UUID_1,
            code: 'IELTS-04',
            course_id: COURSE_UUID,
            start_date: '2027-01-10',
            max_students: 15,
            schedule_text: 'T2, T4 · 19:00–20:30',
            status: 'in_progress',
            courses: { code: 'IELTS-INT', name: 'IELTS Intermediate' },
          },
          {
            id: CLASS_UUID_2,
            code: 'KIDS-00',
            course_id: COURSE_UUID,
            start_date: '2026-08-01',
            max_students: 12,
            schedule_text: 'T7, CN · 09:00–10:30',
            status: 'completed',
            courses: { code: 'KIDS-ST', name: 'Kids Starter' },
          },
        ],
      };
    }

    return { data: [] };
  });

  const detail = await getTeacherById(client, TEACHER_UUID_1);
  assert.equal(detail.full_name, 'Lê Hà My');
  assert.equal(detail.active_class_count, 1);
  assert.equal(detail.total_class_count, 2);
  assert.equal(detail.classes.length, 2);
  assert.equal(detail.classes[0].code, 'IELTS-04');

  const { client: missingClient } = createTeachersMockClient(() => ({
    data: null,
  }));
  await assert.rejects(
    () => getTeacherById(missingClient, TEACHER_UUID_1),
    (err: unknown) =>
      err instanceof TeacherServiceError && err.code === 'NOT_FOUND'
  );
});

test('teachers service: createTeacher & updateTeacher hoạt động đúng và xử lý FORBIDDEN / NOT_FOUND', async () => {
  const { client: createClient, captures: createCaptures } =
    createTeachersMockClient((capture) => {
      if (capture.table === 'teachers' && capture.op === 'insert') {
        const payload = capture.payload as Record<string, unknown>;
        return {
          data: {
            id: TEACHER_UUID_1,
            full_name: payload.full_name,
            phone: payload.phone,
            email: payload.email,
            expertise: payload.expertise,
            is_active: payload.is_active,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
          },
        };
      }
      return { data: null };
    });

  const created = await createTeacher(createClient, {
    fullName: 'Đỗ Ngọc Lan',
    phone: '0901112207',
    email: 'ngoclan@example.com',
    expertise: 'IELTS Academic',
    isActive: true,
  });
  assert.equal(created.full_name, 'Đỗ Ngọc Lan');
  assert.equal(createCaptures[0]?.op, 'insert');

  const { client: forbiddenClient } = createTeachersMockClient(() => ({
    data: null,
    error: { code: '42501', message: 'permission denied' },
  }));
  await assert.rejects(
    () =>
      createTeacher(forbiddenClient, {
        fullName: 'Blocked',
        phone: null,
        email: null,
        expertise: null,
        isActive: true,
      }),
    (err: unknown) =>
      err instanceof TeacherServiceError && err.code === 'FORBIDDEN'
  );

  const { client: updateClient } = createTeachersMockClient((capture) => {
    if (capture.table === 'teachers' && capture.op === 'update') {
      const payload = capture.payload as Record<string, unknown>;
      return {
        data: {
          id: TEACHER_UUID_1,
          full_name: payload.full_name ?? 'Đỗ Ngọc Lan',
          phone: payload.phone ?? '0901112207',
          email: payload.email ?? 'lan.do@example.com',
          expertise: payload.expertise ?? null,
          is_active: payload.is_active ?? false,
          created_at: '2026-12-18T00:00:00Z',
          updated_at: '2026-12-18T00:00:00Z',
        },
      };
    }
    return { data: null };
  });

  const updated = await updateTeacher(updateClient, TEACHER_UUID_1, {
    email: 'lan.do@example.com',
    isActive: false,
  });
  assert.equal(updated.email, 'lan.do@example.com');
  assert.equal(updated.is_active, false);

  const { client: missingUpdateClient } = createTeachersMockClient(() => ({
    data: null,
  }));
  await assert.rejects(
    () => updateTeacher(missingUpdateClient, TEACHER_UUID_1, { isActive: false }),
    (err: unknown) =>
      err instanceof TeacherServiceError && err.code === 'NOT_FOUND'
  );
});

// ---------------------------------------------------------------------------
// 3. Kiểm tra hợp đồng tĩnh cho routes, service và trang /teachers (GL-35)
// ---------------------------------------------------------------------------

test('GL-35 hợp đồng tĩnh: 2 API routes hoàn thiện không có DELETE, service sạch, page /teachers nối UI', () => {
  const routeChecks = [
    {
      file: 'src/app/api/teachers/route.ts',
      readMatrix: 'API_ROLE_MATRIX.catalogRead',
      writeMatrix: 'API_ROLE_MATRIX.catalogWrite',
    },
    {
      file: 'src/app/api/teachers/[id]/route.ts',
      readMatrix: 'API_ROLE_MATRIX.catalogRead',
      writeMatrix: 'API_ROLE_MATRIX.catalogWrite',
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
    path.join(ROOT_DIR, 'src/services/teachers.service.ts'),
    'utf8'
  );
  assert.equal(serviceContent.includes('@/lib/supabase/admin'), false);

  const teachersPageContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/teachers/page.tsx'),
    'utf8'
  );
  assert.ok(teachersPageContent.includes('TeachersWorkspace'));
  assert.equal(teachersPageContent.includes('Placeholder'), false);
  assert.equal(teachersPageContent.includes('Giảng viên'), false);
});
