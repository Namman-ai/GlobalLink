import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  describeRoleTransition,
  formatDateTimeVi,
  validateCreateAccountClient,
  validatePasswordClient,
} from '@/components/accounts/format';
import {
  ACCOUNTS_SERVICE_STATUS,
  AccountServiceError,
  LOCK_BAN_DURATION,
  UNLOCK_BAN_DURATION,
  createAccount,
  getAccountById,
  listAccounts,
  mapAccountError,
  parseAccountActiveFilter,
  parseRoleFilter,
  updateAccount,
  validateCreateAccountPayload,
  validateUpdateAccountPayload,
  type AccountActor,
} from '@/services/accounts.service';
import type { UserRole } from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_2_ID = '22222222-2222-4222-8222-222222222222';
const ADVISOR_ID = '33333333-3333-4333-8333-333333333333';
const CASHIER_ID = '44444444-4444-4444-8444-444444444444';
const ACADEMIC_ID = '55555555-5555-4555-8555-555555555555';

const ADMIN_ACTOR: AccountActor = {
  id: ADMIN_ID,
  role: 'admin',
  isActive: true,
};

interface MockProfile {
  id: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface MockAuthUser {
  id: string;
  email: string;
  last_sign_in_at: string | null;
  ban_duration?: string;
  password?: string;
  user_metadata?: Record<string, unknown>;
}

interface MockStoreOptions {
  profiles?: MockProfile[];
  authUsers?: MockAuthUser[];
  failProfileInsert?: { code?: string; message?: string };
  failProfileUpdate?: { code?: string; message?: string };
  failCreateUser?: { code?: string; status?: number; message?: string };
  listUsersPageSizeOverride?: number;
}

function createMockAdminClient(options: MockStoreOptions = {}) {
  const profiles: MockProfile[] = (options.profiles ?? []).map((p) => ({ ...p }));
  const authUsers: MockAuthUser[] = (options.authUsers ?? []).map((u) => ({
    ...u,
  }));

  const deletedAuthIds: string[] = [];
  const updateAuthCalls: Array<{
    id: string;
    payload: Record<string, unknown>;
  }> = [];
  let createdSeq = 0;

  const client = {
    auth: {
      admin: {
        async listUsers({
          page = 1,
          perPage = 200,
        }: {
          page?: number;
          perPage?: number;
        }) {
          const effectivePerPage = options.listUsersPageSizeOverride ?? perPage;
          const start = (page - 1) * effectivePerPage;
          return {
            data: {
              users: authUsers.slice(start, start + effectivePerPage),
            },
            error: null,
          };
        },
        async getUserById(id: string) {
          const user = authUsers.find((u) => u.id === id);
          if (!user) {
            return {
              data: { user: null },
              error: { status: 404, code: 'user_not_found', message: 'Not found' },
            };
          }
          return { data: { user }, error: null };
        },
        async createUser(payload: {
          email: string;
          password: string;
          email_confirm?: boolean;
          user_metadata?: Record<string, unknown>;
        }) {
          if (options.failCreateUser) {
            return { data: { user: null }, error: options.failCreateUser };
          }
          const exists = authUsers.some(
            (u) => u.email.toLowerCase() === payload.email.toLowerCase()
          );
          if (exists) {
            return {
              data: { user: null },
              error: {
                status: 422,
                code: 'email_exists',
                message: 'A user with this email address has already been registered',
              },
            };
          }
          createdSeq += 1;
          const id = `99999999-9999-4999-8999-${String(createdSeq).padStart(12, '0')}`;
          const created: MockAuthUser = {
            id,
            email: payload.email,
            last_sign_in_at: null,
            password: payload.password,
            user_metadata: payload.user_metadata,
          };
          authUsers.push(created);
          return { data: { user: created }, error: null };
        },
        async deleteUser(id: string) {
          deletedAuthIds.push(id);
          const idx = authUsers.findIndex((u) => u.id === id);
          if (idx >= 0) {
            authUsers.splice(idx, 1);
          }
          return { data: { user: null }, error: null };
        },
        async updateUserById(id: string, payload: Record<string, unknown>) {
          updateAuthCalls.push({ id, payload: { ...payload } });
          const user = authUsers.find((u) => u.id === id);
          if (!user) {
            return {
              data: { user: null },
              error: { status: 404, code: 'user_not_found', message: 'Not found' },
            };
          }
          if (typeof payload.ban_duration === 'string') {
            user.ban_duration = payload.ban_duration;
          }
          if (typeof payload.password === 'string') {
            user.password = payload.password;
          }
          if (payload.user_metadata && typeof payload.user_metadata === 'object') {
            user.user_metadata = {
              ...(user.user_metadata ?? {}),
              ...(payload.user_metadata as Record<string, unknown>),
            };
          }
          return { data: { user }, error: null };
        },
      },
    },
    from(table: string) {
      assert.equal(table, 'profiles');
      let op: 'select' | 'insert' | 'update' = 'select';
      let insertPayload: Record<string, unknown> | null = null;
      let updatePayload: Record<string, unknown> | null = null;
      const eqFilters: Array<[string, unknown]> = [];
      const neqFilters: Array<[string, unknown]> = [];
      let orderDesc = false;

      const applyFilters = () =>
        profiles.filter(
          (row) =>
            eqFilters.every(
              ([col, val]) => (row as unknown as Record<string, unknown>)[col] === val
            ) &&
            neqFilters.every(
              ([col, val]) => (row as unknown as Record<string, unknown>)[col] !== val
            )
        );

      const execute = () => {
        if (op === 'insert' && insertPayload) {
          if (options.failProfileInsert) {
            return { data: null, error: options.failProfileInsert };
          }
          const now = '2026-12-19T02:00:00.000Z';
          const inserted: MockProfile = {
            id: String(insertPayload.id),
            full_name: String(insertPayload.full_name),
            role: insertPayload.role as UserRole,
            is_active: Boolean(insertPayload.is_active),
            created_at: now,
            updated_at: now,
          };
          profiles.push(inserted);
          return { data: inserted, error: null };
        }

        if (op === 'update' && updatePayload) {
          if (options.failProfileUpdate) {
            return { data: null, error: options.failProfileUpdate };
          }
          const matched = applyFilters();
          if (matched.length === 0) {
            return { data: null, error: { code: 'PGRST116', message: 'Not found' } };
          }
          const target = matched[0];
          if (typeof updatePayload.full_name === 'string') {
            target.full_name = updatePayload.full_name;
          }
          if (typeof updatePayload.role === 'string') {
            target.role = updatePayload.role as UserRole;
          }
          if (typeof updatePayload.is_active === 'boolean') {
            target.is_active = updatePayload.is_active;
          }
          target.updated_at = '2026-12-19T03:00:00.000Z';
          return { data: { ...target }, error: null };
        }

        const rows = applyFilters().map((r) => ({ ...r }));
        if (orderDesc) {
          rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
        }
        return { data: rows, error: null };
      };

      const builder: Record<string, unknown> = {
        select() {
          return builder;
        },
        insert(payload: Record<string, unknown>) {
          op = 'insert';
          insertPayload = payload;
          return builder;
        },
        update(payload: Record<string, unknown>) {
          op = 'update';
          updatePayload = payload;
          return builder;
        },
        eq(col: string, val: unknown) {
          eqFilters.push([col, val]);
          return builder;
        },
        neq(col: string, val: unknown) {
          neqFilters.push([col, val]);
          return builder;
        },
        order(_col: string, opts?: { ascending?: boolean }) {
          orderDesc = opts?.ascending === false;
          return builder;
        },
        async maybeSingle() {
          const res = execute();
          if (res.error) {
            return { data: null, error: res.error };
          }
          const list = Array.isArray(res.data) ? res.data : [res.data];
          return { data: list[0] ?? null, error: null };
        },
        async single() {
          const res = execute();
          if (res.error) {
            return { data: null, error: res.error };
          }
          const list = Array.isArray(res.data) ? res.data : [res.data];
          if (!list[0]) {
            return { data: null, error: { code: 'PGRST116', message: 'Not found' } };
          }
          return { data: list[0], error: null };
        },
        then(
          onFulfilled?: (val: unknown) => unknown,
          onRejected?: (err: unknown) => unknown
        ) {
          return Promise.resolve(execute()).then(onFulfilled, onRejected);
        },
      };

      return builder;
    },
  };

  return {
    client: client as unknown as SupabaseClient,
    profiles,
    authUsers,
    deletedAuthIds,
    updateAuthCalls,
  };
}

function seedSampleStore(): MockStoreOptions {
  return {
    profiles: [
      {
        id: ADMIN_ID,
        full_name: 'Nguyễn Quản Trị',
        role: 'admin',
        is_active: true,
        created_at: '2026-12-01T08:00:00.000Z',
        updated_at: '2026-12-01T08:00:00.000Z',
      },
      {
        id: ACADEMIC_ID,
        full_name: 'Nguyễn Văn An',
        role: 'academic',
        is_active: true,
        created_at: '2026-12-02T08:00:00.000Z',
        updated_at: '2026-12-02T08:00:00.000Z',
      },
      {
        id: ADVISOR_ID,
        full_name: 'Lê Minh Tuấn',
        role: 'advisor',
        is_active: false,
        created_at: '2026-12-03T08:00:00.000Z',
        updated_at: '2026-12-03T08:00:00.000Z',
      },
      {
        id: CASHIER_ID,
        full_name: 'Phạm Ngọc Lan',
        role: 'cashier',
        is_active: true,
        created_at: '2026-12-04T08:00:00.000Z',
        updated_at: '2026-12-04T08:00:00.000Z',
      },
    ],
    authUsers: [
      {
        id: ADMIN_ID,
        email: 'admin@globallink.edu.vn',
        last_sign_in_at: '2026-12-19T01:00:00.000Z',
      },
      {
        id: ACADEMIC_ID,
        email: 'an.hocvu@globallink.edu.vn',
        last_sign_in_at: '2026-12-18T10:00:00.000Z',
      },
      {
        id: ADVISOR_ID,
        email: 'tuan.tuvan@globallink.edu.vn',
        last_sign_in_at: null,
      },
      {
        id: CASHIER_ID,
        email: 'lan.thungan@globallink.edu.vn',
        last_sign_in_at: '2026-12-18T15:30:00.000Z',
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// 1. Unit tests: validators, filters, error mapping & UI helpers
// ---------------------------------------------------------------------------

test('validateCreateAccountPayload: chuẩn hóa họ tên/email, giữ nguyên mật khẩu và chặn dữ liệu sai', () => {
  const valid = validateCreateAccountPayload({
    full_name: '  Trần Thị Mai  ',
    email: '  MAI.TuVan@GlobalLink.edu.vn ',
    role: 'advisor',
    password: '  Pass1234  ',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.data, {
      fullName: 'Trần Thị Mai',
      email: 'mai.tuvan@globallink.edu.vn',
      role: 'advisor',
      password: '  Pass1234  ',
    });
  }

  assert.equal(validateCreateAccountPayload(null).ok, false);
  assert.equal(
    validateCreateAccountPayload({
      full_name: '',
      email: 'a@b.vn',
      role: 'advisor',
      password: 'Password1!',
    }).ok,
    false
  );
  assert.equal(
    validateCreateAccountPayload({
      full_name: 'Mai',
      email: 'khong-hop-le',
      role: 'advisor',
      password: 'Password1!',
    }).ok,
    false
  );
  assert.equal(
    validateCreateAccountPayload({
      full_name: 'Mai',
      email: 'mai@globallink.edu.vn',
      role: 'guest',
      password: 'Password1!',
    }).ok,
    false
  );
  const shortPwd = validateCreateAccountPayload({
    full_name: 'Mai',
    email: 'mai@globallink.edu.vn',
    role: 'advisor',
    password: 'short',
  });
  assert.equal(shortPwd.ok, false);
  if (!shortPwd.ok) {
    assert.equal(shortPwd.field, 'password');
  }
});

test('validateUpdateAccountPayload, parseRoleFilter, parseAccountActiveFilter & mapAccountError', () => {
  assert.equal(validateUpdateAccountPayload({}).ok, false);

  const rejectEmail = validateUpdateAccountPayload({
    email: 'new@globallink.edu.vn',
  });
  assert.equal(rejectEmail.ok, false);
  if (!rejectEmail.ok) {
    assert.equal(rejectEmail.field, 'email');
  }

  const validPatch = validateUpdateAccountPayload({
    fullName: '  Tên mới  ',
    role: 'academic',
    is_active: false,
    password: 'NewPassword123',
  });
  assert.equal(validPatch.ok, true);
  if (validPatch.ok) {
    assert.deepEqual(validPatch.data, {
      fullName: 'Tên mới',
      role: 'academic',
      isActive: false,
      password: 'NewPassword123',
    });
  }

  assert.deepEqual(parseRoleFilter(null), { ok: true, value: undefined });
  assert.deepEqual(parseRoleFilter('all'), { ok: true, value: undefined });
  assert.deepEqual(parseRoleFilter('cashier'), { ok: true, value: 'cashier' });
  assert.deepEqual(parseRoleFilter('teacher'), { ok: false });

  assert.deepEqual(parseAccountActiveFilter(null), { ok: true, value: undefined });
  assert.deepEqual(parseAccountActiveFilter('active'), { ok: true, value: true });
  assert.deepEqual(parseAccountActiveFilter('true'), { ok: true, value: true });
  assert.deepEqual(parseAccountActiveFilter('locked'), { ok: true, value: false });
  assert.deepEqual(parseAccountActiveFilter('false'), { ok: true, value: false });
  assert.deepEqual(parseAccountActiveFilter('unknown'), { ok: false });

  const dupErr = mapAccountError({ code: 'email_exists', message: 'exists' });
  assert.equal(dupErr.code, 'CONFLICT');
  assert.equal(dupErr.field, 'email');

  const weakPwdErr = mapAccountError({
    code: 'weak_password',
    message: 'Password is weak',
  });
  assert.equal(weakPwdErr.code, 'VALIDATION_ERROR');
  assert.equal(weakPwdErr.field, 'password');

  const notFoundErr = mapAccountError({ code: 'user_not_found', status: 404 });
  assert.equal(notFoundErr.code, 'NOT_FOUND');

  const rateErr = mapAccountError({ status: 429 });
  assert.equal(rateErr.code, 'RATE_LIMITED');

  const fallbackErr = mapAccountError(new Error('raw postgres secret'));
  assert.equal(fallbackErr.code, 'INTERNAL_ERROR');
  assert.equal(fallbackErr.overrideMessage, undefined);
});

test('UI helpers: describeRoleTransition, formatDateTimeVi & client validation', () => {
  const transition = describeRoleTransition(
    'mai@globallink.edu.vn',
    'advisor',
    'academic'
  );
  assert.match(transition, /mai@globallink\.edu\.vn/);
  assert.match(transition, /Tư vấn/);
  assert.match(transition, /Học vụ/);

  assert.equal(formatDateTimeVi(null, 'Chưa đăng nhập'), 'Chưa đăng nhập');
  assert.notEqual(formatDateTimeVi('2026-12-19T02:00:00.000Z'), '—');

  assert.ok(validatePasswordClient('1234567'));
  assert.equal(validatePasswordClient('12345678'), null);

  const clientErrors = validateCreateAccountClient({
    fullName: '',
    email: 'bad-email',
    password: '123',
  });
  assert.ok(clientErrors.full_name);
  assert.ok(clientErrors.email);
  assert.ok(clientErrors.password);
});

// ---------------------------------------------------------------------------
// 2. Service tests: RBAC, list/filter/paginate, create rollback, lock/unlock invariants
// ---------------------------------------------------------------------------

test('accounts service: chặn người gọi không phải Admin đang hoạt động (BR01, BR02)', async () => {
  const mock = createMockAdminClient(seedSampleStore());
  const nonAdmins: AccountActor[] = [
    { id: ADVISOR_ID, role: 'advisor', isActive: true },
    { id: ACADEMIC_ID, role: 'academic', isActive: true },
    { id: CASHIER_ID, role: 'cashier', isActive: true },
    { id: ADMIN_ID, role: 'admin', isActive: false },
  ];

  for (const actor of nonAdmins) {
    await assert.rejects(
      () => listAccounts(actor, { page: 1, pageSize: 10 }, mock.client),
      (err: unknown) => err instanceof AccountServiceError && err.code === 'FORBIDDEN'
    );
    await assert.rejects(
      () => getAccountById(actor, ADVISOR_ID, mock.client),
      (err: unknown) => err instanceof AccountServiceError && err.code === 'FORBIDDEN'
    );
    await assert.rejects(
      () =>
        createAccount(
          actor,
          {
            fullName: 'Test',
            email: 'test@globallink.edu.vn',
            role: 'advisor',
            password: 'Password123',
          },
          mock.client
        ),
      (err: unknown) => err instanceof AccountServiceError && err.code === 'FORBIDDEN'
    );
    await assert.rejects(
      () => updateAccount(actor, ADVISOR_ID, { isActive: true }, mock.client),
      (err: unknown) => err instanceof AccountServiceError && err.code === 'FORBIDDEN'
    );
  }
});

test('listAccounts & getAccountById: gộp profiles + auth users phân trang, lọc, thống kê và NOT_FOUND', async () => {
  const mock = createMockAdminClient(seedSampleStore());

  const allRes = await listAccounts(
    ADMIN_ACTOR,
    { page: 1, pageSize: 2 },
    mock.client
  );
  assert.equal(allRes.items.length, 2);
  assert.equal(allRes.pagination.total, 4);
  assert.equal(allRes.pagination.totalPages, 2);
  assert.deepEqual(allRes.summary, {
    totalAccounts: 4,
    activeAccounts: 3,
    lockedAccounts: 1,
  });
  assert.equal(allRes.items[0].email, 'lan.thungan@globallink.edu.vn');

  const searchByEmail = await listAccounts(
    ADMIN_ACTOR,
    { page: 1, pageSize: 10, search: 'tuan.tuvan' },
    mock.client
  );
  assert.equal(searchByEmail.items.length, 1);
  assert.equal(searchByEmail.items[0].full_name, 'Lê Minh Tuấn');

  const filteredLocked = await listAccounts(
    ADMIN_ACTOR,
    { page: 1, pageSize: 10, isActive: false },
    mock.client
  );
  assert.equal(filteredLocked.items.length, 1);
  assert.equal(filteredLocked.items[0].id, ADVISOR_ID);

  const filteredRole = await listAccounts(
    ADMIN_ACTOR,
    { page: 1, pageSize: 10, role: 'academic' },
    mock.client
  );
  assert.equal(filteredRole.items.length, 1);
  assert.equal(filteredRole.items[0].id, ACADEMIC_ID);

  // Kiểm chứng vòng lặp phân trang thật của listUsers khi vượt quá 200 auth users
  const bulkProfiles: MockProfile[] = [];
  const bulkAuthUsers: MockAuthUser[] = [];
  for (let i = 1; i <= 205; i += 1) {
    const id = `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, '0')}`;
    bulkProfiles.push({
      id,
      full_name: `Nhân viên ${i}`,
      role: 'advisor',
      is_active: true,
      created_at: new Date(Date.UTC(2026, 11, 1, 0, i, 0)).toISOString(),
      updated_at: new Date(Date.UTC(2026, 11, 1, 0, i, 0)).toISOString(),
    });
    bulkAuthUsers.push({
      id,
      email: `nv${i}@globallink.edu.vn`,
      last_sign_in_at: null,
    });
  }
  const bulkMock = createMockAdminClient({
    profiles: bulkProfiles,
    authUsers: bulkAuthUsers,
  });
  const bulkResult = await listAccounts(
    ADMIN_ACTOR,
    { page: 1, pageSize: 5, search: 'nv205@globallink.edu.vn' },
    bulkMock.client
  );
  assert.equal(bulkResult.pagination.total, 1);
  assert.equal(bulkResult.items[0].email, 'nv205@globallink.edu.vn');
  assert.equal(bulkResult.summary.totalAccounts, 205);

  const detail = await getAccountById(ADMIN_ACTOR, CASHIER_ID, mock.client);
  assert.equal(detail.email, 'lan.thungan@globallink.edu.vn');
  assert.equal(detail.role, 'cashier');

  await assert.rejects(
    () =>
      getAccountById(
        ADMIN_ACTOR,
        '00000000-0000-4000-8000-000000000000',
        mock.client
      ),
    (err: unknown) => err instanceof AccountServiceError && err.code === 'NOT_FOUND'
  );
});

test('createAccount: tạo thành công, báo trùng email CONFLICT và rollback Auth nếu insert profiles lỗi', async () => {
  const mock = createMockAdminClient(seedSampleStore());

  const created = await createAccount(
    ADMIN_ACTOR,
    {
      fullName: 'Trần Thị Mai',
      email: 'mai.tuvan@globallink.edu.vn',
      role: 'advisor',
      password: 'TempPassword123',
    },
    mock.client
  );
  assert.equal(created.email, 'mai.tuvan@globallink.edu.vn');
  assert.equal(created.role, 'advisor');
  assert.equal(created.is_active, true);
  assert.equal(mock.profiles.length, 5);

  await assert.rejects(
    () =>
      createAccount(
        ADMIN_ACTOR,
        {
          fullName: 'Trùng Email',
          email: 'mai.tuvan@globallink.edu.vn',
          role: 'cashier',
          password: 'TempPassword123',
        },
        mock.client
      ),
    (err: unknown) =>
      err instanceof AccountServiceError &&
      err.code === 'CONFLICT' &&
      err.field === 'email'
  );

  // Rollback compensating deleteUser when profiles insert fails
  const failingMock = createMockAdminClient({
    ...seedSampleStore(),
    failProfileInsert: { code: '50000', message: 'insert failed' },
  });
  await assert.rejects(
    () =>
      createAccount(
        ADMIN_ACTOR,
        {
          fullName: 'Rollback User',
          email: 'rollback@globallink.edu.vn',
          role: 'advisor',
          password: 'TempPassword123',
        },
        failingMock.client
      ),
    (err: unknown) => err instanceof AccountServiceError && err.code === 'INTERNAL_ERROR'
  );
  assert.equal(failingMock.deletedAuthIds.length, 1);
  assert.equal(
    failingMock.authUsers.some((u) => u.email === 'rollback@globallink.edu.vn'),
    false
  );
});

test('updateAccount: đổi vai trò/họ tên, đặt lại mật khẩu, khóa/mở khóa + rollback và chặn tự khóa/Admin cuối cùng', async () => {
  const mock = createMockAdminClient(seedSampleStore());

  // 1. Update name + role
  const roleChanged = await updateAccount(
    ADMIN_ACTOR,
    CASHIER_ID,
    { fullName: 'Phạm Ngọc Lan Anh', role: 'academic' },
    mock.client
  );
  assert.equal(roleChanged.full_name, 'Phạm Ngọc Lan Anh');
  assert.equal(roleChanged.role, 'academic');
  const updatedAuthCashier = mock.authUsers.find((u) => u.id === CASHIER_ID);
  assert.equal(
    updatedAuthCashier?.user_metadata?.full_name,
    'Phạm Ngọc Lan Anh'
  );

  // 2. Reset password
  await updateAccount(
    ADMIN_ACTOR,
    CASHIER_ID,
    { password: 'BrandNewPassword9' },
    mock.client
  );
  assert.equal(updatedAuthCashier?.password, 'BrandNewPassword9');

  // 3. Lock & unlock sync ban_duration
  const locked = await updateAccount(
    ADMIN_ACTOR,
    ACADEMIC_ID,
    { isActive: false },
    mock.client
  );
  assert.equal(locked.is_active, false);
  assert.equal(
    mock.authUsers.find((u) => u.id === ACADEMIC_ID)?.ban_duration,
    LOCK_BAN_DURATION
  );

  const unlocked = await updateAccount(
    ADMIN_ACTOR,
    ACADEMIC_ID,
    { isActive: true },
    mock.client
  );
  assert.equal(unlocked.is_active, true);
  assert.equal(
    mock.authUsers.find((u) => u.id === ACADEMIC_ID)?.ban_duration,
    UNLOCK_BAN_DURATION
  );

  // 4. Rollback ban_duration if profiles update fails
  const rollbackMock = createMockAdminClient({
    ...seedSampleStore(),
    failProfileUpdate: { code: '50000', message: 'update failed' },
  });
  await assert.rejects(
    () =>
      updateAccount(
        ADMIN_ACTOR,
        ACADEMIC_ID,
        { isActive: false },
        rollbackMock.client
      ),
    (err: unknown) => err instanceof AccountServiceError && err.code === 'INTERNAL_ERROR'
  );
  assert.equal(rollbackMock.updateAuthCalls.length, 2);
  assert.equal(rollbackMock.updateAuthCalls[0].payload.ban_duration, LOCK_BAN_DURATION);
  assert.equal(
    rollbackMock.updateAuthCalls[1].payload.ban_duration,
    UNLOCK_BAN_DURATION
  );

  // 5. Reject self-lock and self-demotion
  await assert.rejects(
    () => updateAccount(ADMIN_ACTOR, ADMIN_ID, { isActive: false }, mock.client),
    (err: unknown) => err instanceof AccountServiceError && err.code === 'CONFLICT'
  );
  await assert.rejects(
    () => updateAccount(ADMIN_ACTOR, ADMIN_ID, { role: 'advisor' }, mock.client),
    (err: unknown) => err instanceof AccountServiceError && err.code === 'CONFLICT'
  );

  // 6. Reject locking/demoting the last active admin even when called by another actor
  const twoAdminsStore = seedSampleStore();
  twoAdminsStore.profiles!.push({
    id: ADMIN_2_ID,
    full_name: 'Admin Thứ Hai',
    role: 'admin',
    is_active: true,
    created_at: '2026-12-05T08:00:00.000Z',
    updated_at: '2026-12-05T08:00:00.000Z',
  });
  twoAdminsStore.authUsers!.push({
    id: ADMIN_2_ID,
    email: 'admin2@globallink.edu.vn',
    last_sign_in_at: null,
  });

  const twoAdminMock = createMockAdminClient(twoAdminsStore);
  // Allowed when another active admin exists
  const lockedOtherAdmin = await updateAccount(
    ADMIN_ACTOR,
    ADMIN_2_ID,
    { isActive: false },
    twoAdminMock.client
  );
  assert.equal(lockedOtherAdmin.is_active, false);

  // Now ADMIN_ID is the only active admin left — trying to lock or demote via another admin actor fails
  await assert.rejects(
    () =>
      updateAccount(
        { id: ADMIN_2_ID, role: 'admin', isActive: true },
        ADMIN_ID,
        { isActive: false },
        twoAdminMock.client
      ),
    (err: unknown) => err instanceof AccountServiceError && err.code === 'CONFLICT'
  );
  await assert.rejects(
    () =>
      updateAccount(
        { id: ADMIN_2_ID, role: 'admin', isActive: true },
        ADMIN_ID,
        { role: 'academic' },
        twoAdminMock.client
      ),
    (err: unknown) => err instanceof AccountServiceError && err.code === 'CONFLICT'
  );
});

// ---------------------------------------------------------------------------
// 3. Static contract tests: security boundaries & module wiring
// ---------------------------------------------------------------------------

test('GL-31 hợp đồng tĩnh: bảo mật createAdminClient, không có DELETE, đủ guard và nối AccountsWorkspace', () => {
  assert.equal(ACCOUNTS_SERVICE_STATUS, 'ready');

  const routeFiles = [
    'src/app/api/admin/accounts/route.ts',
    'src/app/api/admin/accounts/[id]/route.ts',
  ];

  for (const relPath of routeFiles) {
    const content = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
    assert.match(content, /authorizeApiRequest\(API_ROLE_MATRIX\.accountsManage\)/);
    assert.doesNotMatch(content, /export\s+async\s+function\s+DELETE\b/);
    assert.doesNotMatch(content, /createAdminClient/);
    assert.doesNotMatch(content, /apiNotImplemented/);
    assert.match(content, /Cache-Control.*no-store/);
  }

  // Only accounts.service.ts among src/services/*.ts may import @/lib/supabase/admin
  const servicesDir = path.join(ROOT_DIR, 'src/services');
  for (const entry of fs.readdirSync(servicesDir)) {
    if (!entry.endsWith('.ts')) {
      continue;
    }
    const content = fs.readFileSync(path.join(servicesDir, entry), 'utf8');
    if (entry === 'accounts.service.ts') {
      assert.match(content, /from\s+['"]@\/lib\/supabase\/admin['"]/);
    } else {
      assert.doesNotMatch(
        content,
        /@\/lib\/supabase\/admin|createAdminClient/,
        `${entry} không được phép dùng createAdminClient`
      );
    }
  }

  const pageContent = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/admin/accounts/page.tsx'),
    'utf8'
  );
  assert.match(pageContent, /AccountsWorkspace/);
  assert.doesNotMatch(pageContent, /Placeholder/i);
});
