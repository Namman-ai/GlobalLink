import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  GuardianServiceError,
  createGuardian,
  getGuardianById,
  listGuardiansByStudent,
  mapGuardianDbError,
  normalizeGuardianRow,
  parseGuardianActiveFilter,
  updateGuardian,
  validateCreateGuardianPayload,
  validateUpdateGuardianPayload,
} from '@/services/guardians.service';
import type { Guardian } from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const STUDENT_UUID = '50000000-0000-4000-8000-000000000005';
const GUARDIAN_UUID_1 = '60000000-0000-4000-8000-000000000001';
const GUARDIAN_UUID_2 = '60000000-0000-4000-8000-000000000002';

const REF_DATE = new Date('2026-12-18T10:00:00.000Z');

interface MockQueryCapture {
  table: string;
  op: 'select' | 'insert' | 'update';
  filters: Array<{ method: string; args: unknown[] }>;
  payload?: unknown;
}

function createGuardiansMockClient(
  handler: (
    capture: MockQueryCapture,
    index: number
  ) => {
    data?: unknown;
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
        neq(col: string, val: unknown) {
          capture.filters.push({ method: 'neq', args: [col, val] });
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
        async maybeSingle() {
          return resultProxy();
        },
        async single() {
          return resultProxy();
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

  return { client: client as unknown as SupabaseClient, captures };
}

function makeGuardian(overrides: Partial<Guardian> = {}): Guardian {
  return {
    id: GUARDIAN_UUID_1,
    student_id: STUDENT_UUID,
    full_name: 'Nguyễn Thị Mai',
    relationship: 'Mẹ',
    phone: '0988111001',
    email: 'mai.phuhuynh@example.com',
    is_active: true,
    created_at: '2026-12-18T00:00:00.000Z',
    updated_at: '2026-12-18T00:00:00.000Z',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// 1. Validators & Helpers
// ---------------------------------------------------------------------------

test('validators: validateCreateGuardianPayload chuẩn hóa và kiểm tra bắt buộc họ tên, quan hệ, SĐT', () => {
  const okSnake = validateCreateGuardianPayload({
    full_name: '  Nguyễn Thu Hà  ',
    relationship: ' Mẹ ',
    phone: ' 0988 111 001 ',
    email: '  HA.PHUHUYNH@Example.COM ',
  });
  assert.equal(okSnake.ok, true);
  if (okSnake.ok) {
    assert.deepEqual(okSnake.data, {
      fullName: 'Nguyễn Thu Hà',
      relationship: 'Mẹ',
      phone: '0988 111 001',
      email: 'ha.phuhuynh@example.com',
      isActive: true,
    });
  }

  const okCamel = validateCreateGuardianPayload({
    fullName: 'Trần Văn Hùng',
    relationship: 'Cha',
    phone: '0988111002',
    email: '',
    isActive: false,
  });
  assert.equal(okCamel.ok, true);
  if (okCamel.ok) {
    assert.equal(okCamel.data.email, null);
    assert.equal(okCamel.data.isActive, false);
  }

  const invalidCases: Array<{ body: unknown; expectedField?: string }> = [
    { body: null },
    { body: [] },
    { body: { full_name: '', relationship: 'Mẹ', phone: '0988111001' }, expectedField: 'full_name' },
    { body: { full_name: 'A'.repeat(201), relationship: 'Mẹ', phone: '0988111001' }, expectedField: 'full_name' },
    { body: { full_name: 'Nguyễn Thu Hà', relationship: '  ', phone: '0988111001' }, expectedField: 'relationship' },
    { body: { full_name: 'Nguyễn Thu Hà', relationship: 'R'.repeat(101), phone: '0988111001' }, expectedField: 'relationship' },
    { body: { full_name: 'Nguyễn Thu Hà', relationship: 'Mẹ', phone: '' }, expectedField: 'phone' },
    { body: { full_name: 'Nguyễn Thu Hà', relationship: 'Mẹ', phone: '098811' }, expectedField: 'phone' },
    { body: { full_name: 'Nguyễn Thu Hà', relationship: 'Mẹ', phone: '0988abc111' }, expectedField: 'phone' },
    { body: { full_name: 'Nguyễn Thu Hà', relationship: 'Mẹ', phone: '0988111001', email: 'sai-email' }, expectedField: 'email' },
    { body: { full_name: 'Nguyễn Thu Hà', relationship: 'Mẹ', phone: '0988111001', is_active: 'true' }, expectedField: 'is_active' },
  ];

  for (const item of invalidCases) {
    const res = validateCreateGuardianPayload(item.body);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, 'VALIDATION_ERROR');
      if (item.expectedField) {
        assert.equal(res.field, item.expectedField);
      }
    }
  }
});

test('validators: validateUpdateGuardianPayload chặn đổi student_id, kiểm tra từng phần và từ chối rỗng', () => {
  const emptyRes = validateUpdateGuardianPayload({});
  assert.equal(emptyRes.ok, false);

  const changeStudentRes = validateUpdateGuardianPayload({
    student_id: STUDENT_UUID,
    full_name: 'Tên mới',
  });
  assert.equal(changeStudentRes.ok, false);
  if (!changeStudentRes.ok) {
    assert.equal(changeStudentRes.field, 'student_id');
  }

  const partialRes = validateUpdateGuardianPayload({
    phone: '0912345678',
    email: null,
    isActive: false,
  });
  assert.equal(partialRes.ok, true);
  if (partialRes.ok) {
    assert.deepEqual(partialRes.data, {
      phone: '0912345678',
      email: null,
      isActive: false,
    });
  }
});

test('helpers: parseGuardianActiveFilter, mapGuardianDbError & normalizeGuardianRow', () => {
  assert.deepEqual(parseGuardianActiveFilter(null), { ok: true, value: undefined });
  assert.deepEqual(parseGuardianActiveFilter('all'), { ok: true, value: undefined });
  assert.deepEqual(parseGuardianActiveFilter('true'), { ok: true, value: true });
  assert.deepEqual(parseGuardianActiveFilter('active'), { ok: true, value: true });
  assert.deepEqual(parseGuardianActiveFilter('false'), { ok: true, value: false });
  assert.deepEqual(parseGuardianActiveFilter('inactive'), { ok: true, value: false });
  assert.deepEqual(parseGuardianActiveFilter('unknown'), { ok: false });

  const lastGuardianErr = mapGuardianDbError({
    code: 'P0001',
    message: 'LAST_GUARDIAN_REQUIRED',
  });
  assert.equal(lastGuardianErr.code, 'LAST_GUARDIAN_REQUIRED');
  assert.equal(lastGuardianErr.field, 'is_active');

  assert.equal(mapGuardianDbError({ code: '42501' }).code, 'FORBIDDEN');
  assert.equal(mapGuardianDbError({ code: '23503' }).code, 'NOT_FOUND');
  assert.equal(mapGuardianDbError({ code: '23514' }).code, 'VALIDATION_ERROR');
  assert.equal(mapGuardianDbError({ code: 'PGRST116' }).code, 'NOT_FOUND');
  assert.equal(mapGuardianDbError({ code: '99999' }).code, 'INTERNAL_ERROR');

  const row = normalizeGuardianRow(makeGuardian({ email: null }));
  assert.equal(row.id, GUARDIAN_UUID_1);
  assert.equal(row.email, null);
  assert.throws(
    () => normalizeGuardianRow({ id: GUARDIAN_UUID_1 }),
    (err: unknown) => err instanceof GuardianServiceError && err.code === 'INTERNAL_ERROR'
  );
});

// ---------------------------------------------------------------------------
// 2. Service Operations & BR08 / Phân quyền
// ---------------------------------------------------------------------------

test('guardians service: listGuardiansByStudent & getGuardianById kiểm tra vai trò, học viên tồn tại và lọc trạng thái', async () => {
  const { client: dummyClient } = createGuardiansMockClient(() => ({ data: null }));
  await assert.rejects(
    () => listGuardiansByStudent(dummyClient, 'cashier', STUDENT_UUID),
    (err: unknown) => err instanceof GuardianServiceError && err.code === 'FORBIDDEN'
  );
  await assert.rejects(
    () => getGuardianById(dummyClient, 'admin', GUARDIAN_UUID_1),
    (err: unknown) => err instanceof GuardianServiceError && err.code === 'FORBIDDEN'
  );

  // Học viên không tồn tại -> NOT_FOUND
  const { client: missingStudentClient } = createGuardiansMockClient((capture) => {
    if (capture.table === 'students') {
      return { data: null };
    }
    return { data: [] };
  });
  await assert.rejects(
    () => listGuardiansByStudent(missingStudentClient, 'advisor', STUDENT_UUID),
    (err: unknown) => err instanceof GuardianServiceError && err.code === 'NOT_FOUND'
  );

  // Học vụ đọc được danh sách + tính đúng active_count / total_count khi lọc isActive=true
  const g1 = makeGuardian({ id: GUARDIAN_UUID_1, is_active: true });
  const g2 = makeGuardian({ id: GUARDIAN_UUID_2, full_name: 'Võ Văn Hùng', relationship: 'Cha', is_active: false });
  const { client: listClient } = createGuardiansMockClient((capture) => {
    if (capture.table === 'students') {
      return { data: { id: STUDENT_UUID } };
    }
    if (capture.table === 'guardians') {
      return { data: [g1, g2] };
    }
    return { data: null };
  });

  const filtered = await listGuardiansByStudent(listClient, 'academic', STUDENT_UUID, {
    isActive: true,
  });
  assert.equal(filtered.student_id, STUDENT_UUID);
  assert.equal(filtered.total_count, 2);
  assert.equal(filtered.active_count, 1);
  assert.equal(filtered.items.length, 1);
  assert.equal(filtered.items[0]?.id, GUARDIAN_UUID_1);

  const { client: getClient } = createGuardiansMockClient(() => ({ data: g1 }));
  const fetched = await getGuardianById(getClient, 'academic', GUARDIAN_UUID_1);
  assert.equal(fetched.full_name, 'Nguyễn Thị Mai');
});

test('guardians service: createGuardian kiểm tra học viên tồn tại & tạo mới', async () => {
  const createdRow = makeGuardian();
  const { client, captures } = createGuardiansMockClient((capture) => {
    if (capture.table === 'students') {
      return { data: { id: STUDENT_UUID } };
    }
    if (capture.table === 'guardians' && capture.op === 'insert') {
      return { data: createdRow };
    }
    return { data: null };
  });

  const result = await createGuardian(client, STUDENT_UUID, {
    fullName: 'Nguyễn Thị Mai',
    relationship: 'Mẹ',
    phone: '0988111001',
    email: 'mai.phuhuynh@example.com',
    isActive: true,
  });
  assert.equal(result.id, GUARDIAN_UUID_1);
  assert.equal(
    captures.some((c) => c.table === 'guardians' && c.op === 'insert'),
    true
  );
});

test('guardians service: updateGuardian thực thi BR08 LAST_GUARDIAN_REQUIRED & các ngoại lệ hợp lệ', async () => {
  const activeGuardian = makeGuardian({ is_active: true });

  // 1. Học viên dưới 18 tuổi, đã đăng ký lớp, đây là người giám hộ active duy nhất -> chặn pre-check
  const { client: blockedClient, captures: blockedCaptures } =
    createGuardiansMockClient((capture) => {
      if (capture.table === 'guardians' && capture.op === 'select') {
        const hasNeq = capture.filters.some((f) => f.method === 'neq');
        return hasNeq ? { data: [] } : { data: activeGuardian };
      }
      if (capture.table === 'students') {
        return { data: { id: STUDENT_UUID, date_of_birth: '2014-06-22' } };
      }
      if (capture.table === 'enrollments') {
        return { data: [{ id: '70000000-0000-4000-8000-000000000001' }] };
      }
      return { data: null };
    });

  await assert.rejects(
    () =>
      updateGuardian(
        blockedClient,
        GUARDIAN_UUID_1,
        { isActive: false },
        REF_DATE
      ),
    (err: unknown) =>
      err instanceof GuardianServiceError &&
      err.code === 'LAST_GUARDIAN_REQUIRED' &&
      err.field === 'is_active'
  );
  assert.equal(
    blockedCaptures.some((c) => c.op === 'update'),
    false
  );

  // 2. Học viên dưới 18 tuổi đã đăng ký lớp, nhưng còn người giám hộ active khác -> cho phép ngừng liên hệ
  const deactivated = makeGuardian({ is_active: false });
  const { client: twoGuardiansClient } = createGuardiansMockClient((capture) => {
    if (capture.table === 'guardians' && capture.op === 'select') {
      const hasNeq = capture.filters.some((f) => f.method === 'neq');
      return hasNeq
        ? { data: [{ id: GUARDIAN_UUID_2 }] }
        : { data: activeGuardian };
    }
    if (capture.table === 'students') {
      return { data: { id: STUDENT_UUID, date_of_birth: '2014-06-22' } };
    }
    if (capture.table === 'enrollments') {
      return { data: [{ id: '70000000-0000-4000-8000-000000000001' }] };
    }
    if (capture.table === 'guardians' && capture.op === 'update') {
      return { data: deactivated };
    }
    return { data: null };
  });

  const resTwo = await updateGuardian(
    twoGuardiansClient,
    GUARDIAN_UUID_1,
    { isActive: false },
    REF_DATE
  );
  assert.equal(resTwo.is_active, false);

  // 3. Học viên dưới 18 tuổi nhưng CHƯA đăng ký lớp -> cho phép ngừng liên hệ
  const { client: notEnrolledClient } = createGuardiansMockClient((capture) => {
    if (capture.table === 'guardians' && capture.op === 'select') {
      const hasNeq = capture.filters.some((f) => f.method === 'neq');
      return hasNeq ? { data: [] } : { data: activeGuardian };
    }
    if (capture.table === 'students') {
      return { data: { id: STUDENT_UUID, date_of_birth: '2014-06-22' } };
    }
    if (capture.table === 'enrollments') {
      return { data: [] };
    }
    if (capture.table === 'guardians' && capture.op === 'update') {
      return { data: deactivated };
    }
    return { data: null };
  });
  const resNotEnrolled = await updateGuardian(
    notEnrolledClient,
    GUARDIAN_UUID_1,
    { isActive: false },
    REF_DATE
  );
  assert.equal(resNotEnrolled.is_active, false);

  // 4. Học viên đủ 18 tuổi đã đăng ký lớp -> cho phép ngừng liên hệ
  const { client: adultClient } = createGuardiansMockClient((capture) => {
    if (capture.table === 'guardians' && capture.op === 'select') {
      return { data: activeGuardian };
    }
    if (capture.table === 'students') {
      return { data: { id: STUDENT_UUID, date_of_birth: '2001-05-14' } };
    }
    if (capture.table === 'guardians' && capture.op === 'update') {
      return { data: deactivated };
    }
    return { data: null };
  });
  const resAdult = await updateGuardian(
    adultClient,
    GUARDIAN_UUID_1,
    { isActive: false },
    REF_DATE
  );
  assert.equal(resAdult.is_active, false);

  // 5. Kích hoạt lại người giám hộ đang ngừng hoạt động
  const reactivated = makeGuardian({ is_active: true });
  const { client: reactivateClient } = createGuardiansMockClient((capture) => {
    if (capture.table === 'guardians' && capture.op === 'select') {
      return { data: deactivated };
    }
    if (capture.table === 'guardians' && capture.op === 'update') {
      return { data: reactivated };
    }
    return { data: null };
  });
  const resReactivated = await updateGuardian(
    reactivateClient,
    GUARDIAN_UUID_1,
    { isActive: true },
    REF_DATE
  );
  assert.equal(resReactivated.is_active, true);

  // 6. Trigger DB trả về P0001 LAST_GUARDIAN_REQUIRED (race condition) -> ánh xạ đúng LAST_GUARDIAN_REQUIRED
  const { client: triggerClient } = createGuardiansMockClient((capture) => {
    if (capture.table === 'guardians' && capture.op === 'select') {
      const hasNeq = capture.filters.some((f) => f.method === 'neq');
      return hasNeq ? { data: [{ id: GUARDIAN_UUID_2 }] } : { data: activeGuardian };
    }
    if (capture.table === 'students') {
      return { data: { id: STUDENT_UUID, date_of_birth: '2014-06-22' } };
    }
    if (capture.table === 'enrollments') {
      return { data: [{ id: '70000000-0000-4000-8000-000000000001' }] };
    }
    if (capture.table === 'guardians' && capture.op === 'update') {
      return { error: { code: 'P0001', message: 'LAST_GUARDIAN_REQUIRED' } };
    }
    return { data: null };
  });
  await assert.rejects(
    () =>
      updateGuardian(
        triggerClient,
        GUARDIAN_UUID_1,
        { isActive: false },
        REF_DATE
      ),
    (err: unknown) =>
      err instanceof GuardianServiceError && err.code === 'LAST_GUARDIAN_REQUIRED'
  );

  // 7. RLS chặn UPDATE trả 0 dòng -> FORBIDDEN
  const { client: rlsUpdateClient } = createGuardiansMockClient((capture) => {
    if (capture.table === 'guardians' && capture.op === 'select') {
      return { data: activeGuardian };
    }
    if (capture.table === 'guardians' && capture.op === 'update') {
      return { data: null };
    }
    return { data: null };
  });
  await assert.rejects(
    () =>
      updateGuardian(
        rlsUpdateClient,
        GUARDIAN_UUID_1,
        { fullName: 'Học vụ cố sửa' },
        REF_DATE
      ),
    (err: unknown) => err instanceof GuardianServiceError && err.code === 'FORBIDDEN'
  );
});

// ---------------------------------------------------------------------------
// 3. Hợp đồng tĩnh GL-38
// ---------------------------------------------------------------------------

test('GL-38 hợp đồng tĩnh: API routes hoàn thiện không có DELETE, không dùng admin client, UI nối GuardianForm', () => {
  const routeChecks = [
    {
      file: 'src/app/api/students/[id]/guardians/route.ts',
      readMatrix: 'API_ROLE_MATRIX.guardiansRead',
      writeMatrix: 'API_ROLE_MATRIX.guardiansWrite',
    },
    {
      file: 'src/app/api/guardians/[id]/route.ts',
      readMatrix: 'API_ROLE_MATRIX.guardiansRead',
      writeMatrix: 'API_ROLE_MATRIX.guardiansWrite',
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
    path.join(ROOT_DIR, 'src/services/guardians.service.ts'),
    'utf8'
  );
  assert.equal(serviceContent.includes('@/lib/supabase/admin'), false);

  const detailContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/students/StudentDetailView.tsx'),
    'utf8'
  );
  assert.equal(
    detailContent.includes('thuộc module Quản lý người giám hộ'),
    false
  );
  assert.ok(detailContent.includes('onAddGuardian'));
  assert.ok(detailContent.includes('onEditGuardian'));
  assert.ok(detailContent.includes('onToggleGuardianActive'));

  const workspaceContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/students/StudentsWorkspace.tsx'),
    'utf8'
  );
  assert.ok(workspaceContent.includes('GuardianForm'));
  assert.ok(workspaceContent.includes('createGuardian'));
  assert.ok(workspaceContent.includes('editGuardian'));

  const guardianFormContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/students/GuardianForm.tsx'),
    'utf8'
  );
  assert.ok(guardianFormContent.includes('LAST_GUARDIAN_REQUIRED'));
});
