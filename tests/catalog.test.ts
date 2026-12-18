import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CatalogServiceError,
  createCourse,
  createProgram,
  getCourseById,
  getProgramById,
  listCourses,
  listPrograms,
  mapCatalogDbError,
  normalizeCourseRow,
  normalizeProgramRow,
  parseActiveFilter,
  sanitizePostgrestSearch,
  updateCourse,
  updateProgram,
  validateCreateCoursePayload,
  validateCreateProgramPayload,
  validateUpdateCoursePayload,
  validateUpdateProgramPayload,
} from '@/services/catalog.service';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const PROGRAM_UUID = '10000000-0000-4000-8000-000000000001';
const COURSE_UUID = '20000000-0000-4000-8000-000000000001';
const CLASS_UUID = '40000000-0000-4000-8000-000000000001';

interface MockQueryCapture {
  table: string;
  op: 'select' | 'insert' | 'update';
  filters: Array<{ method: string; args: unknown[] }>;
  payload?: unknown;
}

function createCatalogMockClient(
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

test('validators: validateCreateProgramPayload & validateUpdateProgramPayload', () => {
  assert.equal(validateCreateProgramPayload(null).ok, false);
  assert.equal(validateCreateProgramPayload([]).ok, false);

  const missingName = validateCreateProgramPayload({ name: '   ' });
  assert.equal(missingName.ok, false);
  if (!missingName.ok) {
    assert.equal(missingName.field, 'name');
  }

  const validCreate = validateCreateProgramPayload({
    name: '  Luyện thi IELTS  ',
    description: '  Lộ trình 5.0 - 6.5+  ',
  });
  assert.deepEqual(validCreate, {
    ok: true,
    data: {
      name: 'Luyện thi IELTS',
      description: 'Lộ trình 5.0 - 6.5+',
      isActive: true,
    },
  });

  const emptyPatch = validateUpdateProgramPayload({});
  assert.equal(emptyPatch.ok, false);

  const validPatch = validateUpdateProgramPayload({
    is_active: false,
    description: '   ',
  });
  assert.deepEqual(validPatch, {
    ok: true,
    data: {
      description: null,
      isActive: false,
    },
  });
});

test('validators: validateCreateCoursePayload & validateUpdateCoursePayload', () => {
  const missingProgram = validateCreateCoursePayload({
    program_id: 'not-a-uuid',
    code: 'IELTS-FND',
    name: 'IELTS Foundation',
    level: 'Foundation',
    duration_weeks: 12,
    list_price: 6000000,
  });
  assert.equal(missingProgram.ok, false);
  if (!missingProgram.ok) {
    assert.equal(missingProgram.field, 'program_id');
  }

  const negativePrice = validateCreateCoursePayload({
    program_id: PROGRAM_UUID,
    code: 'IELTS-FND',
    name: 'IELTS Foundation',
    level: 'Foundation',
    duration_weeks: 12,
    list_price: -100000,
  });
  assert.equal(negativePrice.ok, false);
  if (!negativePrice.ok) {
    assert.equal(negativePrice.field, 'list_price');
    assert.equal(negativePrice.message, 'Học phí không được âm');
  }

  const badDuration = validateCreateCoursePayload({
    program_id: PROGRAM_UUID,
    code: 'IELTS-FND',
    name: 'IELTS Foundation',
    level: 'Foundation',
    duration_weeks: 0,
    list_price: 3000000,
  });
  assert.equal(badDuration.ok, false);
  if (!badDuration.ok) {
    assert.equal(badDuration.field, 'duration_weeks');
  }

  const validCourse = validateCreateCoursePayload({
    programId: PROGRAM_UUID,
    code: '  ielts-fnd ',
    name: '  IELTS Foundation 5.0+  ',
    description: '  Nền tảng học thuật  ',
    level: ' Foundation ',
    durationWeeks: 12,
    listPrice: 6000000,
  });
  assert.deepEqual(validCourse, {
    ok: true,
    data: {
      programId: PROGRAM_UUID,
      code: 'IELTS-FND',
      name: 'IELTS Foundation 5.0+',
      description: 'Nền tảng học thuật',
      level: 'Foundation',
      durationWeeks: 12,
      listPrice: 6000000,
      isActive: true,
    },
  });

  const validUpdate = validateUpdateCoursePayload({
    list_price: 6500000,
    is_active: false,
  });
  assert.deepEqual(validUpdate, {
    ok: true,
    data: {
      listPrice: 6500000,
      isActive: false,
    },
  });
});

test('helpers: parseActiveFilter, sanitizePostgrestSearch, mapCatalogDbError & row normalizers', () => {
  assert.deepEqual(parseActiveFilter(null), { ok: true, value: undefined });
  assert.deepEqual(parseActiveFilter('all'), { ok: true, value: undefined });
  assert.deepEqual(parseActiveFilter('true'), { ok: true, value: true });
  assert.deepEqual(parseActiveFilter('active'), { ok: true, value: true });
  assert.deepEqual(parseActiveFilter('false'), { ok: true, value: false });
  assert.deepEqual(parseActiveFilter('inactive'), { ok: true, value: false });
  assert.deepEqual(parseActiveFilter('invalid'), { ok: false });

  assert.equal(
    sanitizePostgrestSearch('IELTS,name.ilike.%abc*()'),
    'IELTS name.ilike. abc'
  );

  const dupCodeErr = mapCatalogDbError({
    code: '23505',
    message: 'duplicate key value violates unique constraint "courses_code_key"',
  });
  assert.equal(dupCodeErr.code, 'CONFLICT');
  assert.equal(dupCodeErr.field, 'code');

  const fkErr = mapCatalogDbError({ code: '23503' });
  assert.equal(fkErr.code, 'NOT_FOUND');
  assert.equal(fkErr.field, 'program_id');

  const rlsErr = mapCatalogDbError({ code: '42501' });
  assert.equal(rlsErr.code, 'FORBIDDEN');

  const normalizedCourse = normalizeCourseRow({
    id: COURSE_UUID,
    program_id: PROGRAM_UUID,
    code: 'IELTS-FND',
    name: 'IELTS Foundation',
    description: null,
    level: 'Foundation',
    duration_weeks: '12',
    list_price: '6000000',
    is_active: true,
    created_at: '2026-12-18T00:00:00Z',
    updated_at: '2026-12-18T00:00:00Z',
    programs: { name: 'Luyện thi IELTS', is_active: true },
  });
  assert.equal(normalizedCourse.duration_weeks, 12);
  assert.equal(normalizedCourse.list_price, 6000000);
  assert.equal(normalizedCourse.program_name, 'Luyện thi IELTS');

  const normalizedProgram = normalizeProgramRow({
    id: PROGRAM_UUID,
    name: 'Luyện thi IELTS',
    description: null,
    is_active: true,
    created_at: '2026-12-18T00:00:00Z',
    updated_at: '2026-12-18T00:00:00Z',
  });
  assert.equal(normalizedProgram.name, 'Luyện thi IELTS');
});

// ---------------------------------------------------------------------------
// 2. Unit test dịch vụ catalog.service.ts với SupabaseClient giả lập
// ---------------------------------------------------------------------------

test('programs service: listPrograms gộp đếm khóa học theo batch, getProgramById, createProgram, updateProgram', async () => {
  const { client: listClient, captures: listCaptures } = createCatalogMockClient(
    (capture) => {
      if (capture.table === 'programs') {
        return {
          data: [
            {
              id: PROGRAM_UUID,
              name: 'Luyện thi IELTS',
              description: 'Band 5.0 - 6.5+',
              is_active: true,
              created_at: '2026-12-18T00:00:00Z',
              updated_at: '2026-12-18T00:00:00Z',
            },
          ],
          count: 1,
        };
      }
      if (capture.table === 'courses') {
        return {
          data: [
            { program_id: PROGRAM_UUID, is_active: true },
            { program_id: PROGRAM_UUID, is_active: false },
          ],
        };
      }
      return { data: [] };
    }
  );

  const listResult = await listPrograms(listClient, {
    page: 1,
    pageSize: 10,
    search: 'IELTS',
    isActive: true,
  });

  assert.equal(listResult.items.length, 1);
  assert.equal(listResult.items[0].course_count, 2);
  assert.equal(listResult.items[0].active_course_count, 1);
  assert.equal(listResult.pagination.total, 1);
  assert.equal(listCaptures.length, 2);
  assert.equal(listCaptures[1].table, 'courses');

  const { client: notFoundClient } = createCatalogMockClient(() => ({
    data: null,
  }));
  await assert.rejects(
    () => getProgramById(notFoundClient, PROGRAM_UUID),
    (err: unknown) =>
      err instanceof CatalogServiceError && err.code === 'NOT_FOUND'
  );

  const { client: detailClient } = createCatalogMockClient((capture) => {
    if (capture.table === 'programs' && capture.op === 'select') {
      return {
        data: {
          id: PROGRAM_UUID,
          name: 'Luyện thi IELTS',
          description: null,
          is_active: true,
          created_at: '2026-12-18T00:00:00Z',
          updated_at: '2026-12-18T00:00:00Z',
        },
      };
    }
    if (capture.table === 'courses') {
      return {
        data: [
          {
            id: COURSE_UUID,
            program_id: PROGRAM_UUID,
            code: 'IELTS-FND',
            name: 'IELTS Foundation',
            description: null,
            level: 'Foundation',
            duration_weeks: 12,
            list_price: 6000000,
            is_active: true,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
          },
        ],
      };
    }
    return { data: null };
  });

  const detail = await getProgramById(detailClient, PROGRAM_UUID);
  assert.equal(detail.course_count, 1);
  assert.equal(detail.courses[0].program_name, 'Luyện thi IELTS');

  const { client: writeClient } = createCatalogMockClient((capture) => ({
    data: {
      id: PROGRAM_UUID,
      name:
        (capture.payload as { name?: string })?.name ?? 'Tiếng Anh Thương mại',
      description: null,
      is_active:
        (capture.payload as { is_active?: boolean })?.is_active ?? true,
      created_at: '2026-12-18T00:00:00Z',
      updated_at: '2026-12-18T00:00:00Z',
    },
  }));

  const created = await createProgram(writeClient, {
    name: 'Tiếng Anh Thương mại',
    description: null,
    isActive: true,
  });
  assert.equal(created.name, 'Tiếng Anh Thương mại');

  const deactivated = await updateProgram(writeClient, PROGRAM_UUID, {
    isActive: false,
  });
  assert.equal(deactivated.is_active, false);
});

test('courses service: listCourses, getCourseById theo quyền RLS Admin vs Học vụ/Tư vấn, createCourse & updateCourse (BR03)', async () => {
  const { client: listClient } = createCatalogMockClient(() => ({
    data: [
      {
        id: COURSE_UUID,
        program_id: PROGRAM_UUID,
        code: 'IELTS-FND',
        name: 'IELTS Foundation',
        description: 'Nền tảng',
        level: 'Foundation',
        duration_weeks: 12,
        list_price: '6000000',
        is_active: true,
        created_at: '2026-12-18T00:00:00Z',
        updated_at: '2026-12-18T00:00:00Z',
        programs: { name: 'Luyện thi IELTS', is_active: true },
      },
    ],
    count: 1,
  }));

  const coursesRes = await listCourses(listClient, {
    page: 1,
    pageSize: 10,
    programId: PROGRAM_UUID,
    isActive: true,
    search: 'IELTS',
  });
  assert.equal(coursesRes.items.length, 1);
  assert.equal(coursesRes.items[0].list_price, 6000000);

  // Admin: includeEnrollmentStats = false -> KHÔNG truy vấn bảng enrollments
  const { client: adminClient, captures: adminCaptures } =
    createCatalogMockClient((capture) => {
      if (capture.table === 'courses') {
        return {
          data: {
            id: COURSE_UUID,
            program_id: PROGRAM_UUID,
            code: 'IELTS-FND',
            name: 'IELTS Foundation',
            description: null,
            level: 'Foundation',
            duration_weeks: 12,
            list_price: 6000000,
            is_active: true,
            created_at: '2026-12-18T00:00:00Z',
            updated_at: '2026-12-18T00:00:00Z',
            programs: { name: 'Luyện thi IELTS', is_active: true },
          },
        };
      }
      if (capture.table === 'classes') {
        return { data: [{ id: CLASS_UUID }] };
      }
      throw new Error(`Không được phép truy vấn bảng ${capture.table}`);
    });

  const adminDetail = await getCourseById(adminClient, COURSE_UUID, {
    includeEnrollmentStats: false,
  });
  assert.equal(adminDetail.class_count, 1);
  assert.equal(adminDetail.enrollment_count, null);
  assert.equal(adminDetail.has_enrollments, null);
  assert.equal(
    adminCaptures.some((c) => c.table === 'enrollments'),
    false
  );

  // Học vụ / Tư vấn: includeEnrollmentStats = true -> đếm enrollments
  const { client: academicClient } = createCatalogMockClient((capture) => {
    if (capture.table === 'courses') {
      return {
        data: {
          id: COURSE_UUID,
          program_id: PROGRAM_UUID,
          code: 'IELTS-FND',
          name: 'IELTS Foundation',
          description: null,
          level: 'Foundation',
          duration_weeks: 12,
          list_price: 6000000,
          is_active: true,
          created_at: '2026-12-18T00:00:00Z',
          updated_at: '2026-12-18T00:00:00Z',
          programs: { name: 'Luyện thi IELTS', is_active: true },
        },
      };
    }
    if (capture.table === 'classes') {
      return { data: [{ id: CLASS_UUID }] };
    }
    if (capture.table === 'enrollments') {
      return { data: null, count: 4 };
    }
    return { data: null };
  });

  const academicDetail = await getCourseById(academicClient, COURSE_UUID, {
    includeEnrollmentStats: true,
  });
  assert.equal(academicDetail.enrollment_count, 4);
  assert.equal(academicDetail.has_enrollments, true);

  // createCourse: chương trình không tồn tại -> NOT_FOUND
  const { client: missingProgClient } = createCatalogMockClient(() => ({
    data: null,
  }));
  await assert.rejects(
    () =>
      createCourse(missingProgClient, {
        programId: PROGRAM_UUID,
        code: 'NEW-01',
        name: 'New Course',
        description: null,
        level: 'Beginner',
        durationWeeks: 8,
        listPrice: 3000000,
        isActive: true,
      }),
    (err: unknown) =>
      err instanceof CatalogServiceError &&
      err.code === 'NOT_FOUND' &&
      err.field === 'program_id'
  );

  // createCourse: trùng mã khóa học (23505) -> CONFLICT
  const { client: dupCourseClient } = createCatalogMockClient((capture) => {
    if (capture.table === 'programs') {
      return { data: { id: PROGRAM_UUID } };
    }
    return {
      data: null,
      error: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "courses_code_key"',
      },
    };
  });
  await assert.rejects(
    () =>
      createCourse(dupCourseClient, {
        programId: PROGRAM_UUID,
        code: 'IELTS-FND',
        name: 'Duplicate',
        description: null,
        level: 'Foundation',
        durationWeeks: 12,
        listPrice: 6000000,
        isActive: true,
      }),
    (err: unknown) =>
      err instanceof CatalogServiceError &&
      err.code === 'CONFLICT' &&
      err.field === 'code'
  );

  // updateCourse: đổi học phí & ngừng hoạt động (BR03, BR09)
  const { client: updateCourseClient } = createCatalogMockClient((capture) => {
    if (capture.table === 'courses' && capture.op === 'update') {
      const payload = capture.payload as Record<string, unknown>;
      return {
        data: {
          id: COURSE_UUID,
          program_id: PROGRAM_UUID,
          code: 'IELTS-FND',
          name: 'IELTS Foundation',
          description: null,
          level: 'Foundation',
          duration_weeks: 12,
          list_price: payload.list_price ?? 6000000,
          is_active: payload.is_active ?? true,
          created_at: '2026-12-18T00:00:00Z',
          updated_at: '2026-12-18T00:00:00Z',
          programs: { name: 'Luyện thi IELTS', is_active: true },
        },
      };
    }
    return { data: null };
  });

  const updatedCourse = await updateCourse(updateCourseClient, COURSE_UUID, {
    listPrice: 6500000,
    isActive: false,
  });
  assert.equal(updatedCourse.list_price, 6500000);
  assert.equal(updatedCourse.is_active, false);
});

// ---------------------------------------------------------------------------
// 3. Kiểm tra hợp đồng tĩnh cho routes, service và trang /courses (GL-34)
// ---------------------------------------------------------------------------

test('GL-34 hợp đồng tĩnh: 4 API routes hoàn thiện không có DELETE, service sạch, page /courses nối UI', () => {
  const routeChecks = [
    {
      file: 'src/app/api/programs/route.ts',
      readMatrix: 'API_ROLE_MATRIX.catalogRead',
      writeMatrix: 'API_ROLE_MATRIX.catalogWrite',
    },
    {
      file: 'src/app/api/programs/[id]/route.ts',
      readMatrix: 'API_ROLE_MATRIX.catalogRead',
      writeMatrix: 'API_ROLE_MATRIX.catalogWrite',
    },
    {
      file: 'src/app/api/courses/route.ts',
      readMatrix: 'API_ROLE_MATRIX.catalogRead',
      writeMatrix: 'API_ROLE_MATRIX.catalogWrite',
    },
    {
      file: 'src/app/api/courses/[id]/route.ts',
      readMatrix: 'API_ROLE_MATRIX.catalogRead',
      writeMatrix: 'API_ROLE_MATRIX.catalogWrite',
    },
  ];

  for (const check of routeChecks) {
    const content = fs.readFileSync(path.join(ROOT_DIR, check.file), 'utf8');
    assert.ok(content.includes(check.readMatrix), `${check.file} thiếu ${check.readMatrix}`);
    assert.ok(content.includes(check.writeMatrix), `${check.file} thiếu ${check.writeMatrix}`);
    assert.equal(
      content.includes('apiNotImplemented'),
      false,
      `${check.file} vẫn còn apiNotImplemented`
    );
    assert.equal(
      /export\s+async\s+function\s+DELETE\b/.test(content),
      false,
      `${check.file} không được phép có DELETE (BR03)`
    );
  }

  const serviceContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/services/catalog.service.ts'),
    'utf8'
  );
  assert.equal(serviceContent.includes('CATALOG_SERVICE_STATUS'), false);
  assert.equal(serviceContent.includes('@/lib/supabase/admin'), false);

  const coursesPageContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/courses/page.tsx'),
    'utf8'
  );
  assert.ok(coursesPageContent.includes('CatalogWorkspace'));
  assert.equal(coursesPageContent.includes('Placeholder'), false);
});
