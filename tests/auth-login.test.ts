import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { INACTIVE_ACCOUNT_MESSAGE } from '@/lib/auth/session';
import {
  AuthServiceError,
  INVALID_CREDENTIALS_MESSAGE,
  resolvePostLoginRedirect,
  signInWithEmailPassword,
  signOutCurrentSession,
  validateLoginPayload,
} from '@/services/auth.service';
import type { Profile, UserRole } from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

interface MockAuthClientOptions {
  signInResult?: {
    data: { user: { id: string; email?: string } | null };
    error: unknown;
  };
  signOutResult?: { error: unknown };
  profile?: Pick<Profile, 'id' | 'full_name' | 'role' | 'is_active'> | null;
  profileError?: unknown;
}

function createMockLoginClient(options: MockAuthClientOptions) {
  const signOutCalls: Array<{ scope?: string } | undefined> = [];
  const signInCalls: Array<{ email: string; password: string }> = [];

  const client = {
    auth: {
      async signInWithPassword(credentials: { email: string; password: string }) {
        signInCalls.push(credentials);
        return (
          options.signInResult ?? {
            data: { user: null },
            error: null,
          }
        );
      },
      async signOut(params?: { scope?: string }) {
        signOutCalls.push(params);
        return options.signOutResult ?? { error: null };
      },
    },
    from(table: string) {
      assert.equal(table, 'profiles');
      const builder = {
        select() {
          return builder;
        },
        eq() {
          return builder;
        },
        async maybeSingle() {
          if (options.profileError) {
            return { data: null, error: options.profileError };
          }
          return { data: options.profile ?? null, error: null };
        },
      };
      return builder;
    },
  };

  return {
    supabase: client as unknown as SupabaseClient,
    signInCalls,
    signOutCalls,
  };
}

// ---------------------------------------------------------------------------
// 1. Kiểm tra dữ liệu đầu vào (validateLoginPayload)
// ---------------------------------------------------------------------------

test('validateLoginPayload: chuẩn hóa email, giữ nguyên mật khẩu và từ chối dữ liệu sai', () => {
  const valid = validateLoginPayload({
    email: '  Advisor@GlobalLink.edu.vn ',
    password: '  GlobalLink@2026  ',
    next: '/students?page=2',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.email, 'advisor@globallink.edu.vn');
    assert.equal(valid.data.password, '  GlobalLink@2026  ');
    assert.equal(valid.data.next, '/students?page=2');
  }

  for (const badBody of [null, 'string', 123, []]) {
    const res = validateLoginPayload(badBody);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, 'VALIDATION_ERROR');
    }
  }

  for (const badEmail of [undefined, '', '   ', 'not-an-email', 'a@b']) {
    const res = validateLoginPayload({
      email: badEmail,
      password: 'secret',
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, 'VALIDATION_ERROR');
      assert.equal(res.field, 'email');
    }
  }

  const emptyPass = validateLoginPayload({
    email: 'admin@globallink.edu.vn',
    password: '',
  });
  assert.equal(emptyPass.ok, false);
  if (!emptyPass.ok) {
    assert.equal(emptyPass.code, 'VALIDATION_ERROR');
    assert.equal(emptyPass.field, 'password');
  }

  const longPass = validateLoginPayload({
    email: 'admin@globallink.edu.vn',
    password: 'x'.repeat(129),
  });
  assert.equal(longPass.ok, false);
  if (!longPass.ok) {
    assert.equal(longPass.code, 'VALIDATION_ERROR');
    assert.equal(longPass.field, 'password');
  }
});

// ---------------------------------------------------------------------------
// 2. Điều hướng sau đăng nhập theo vai trò & chống Open Redirect
// ---------------------------------------------------------------------------

test('resolvePostLoginRedirect: điều hướng mặc định theo 4 vai trò và lọc ?next= an toàn', () => {
  const defaultExpectations: Array<{ role: UserRole; expected: string }> = [
    { role: 'admin', expected: '/admin/accounts' },
    { role: 'academic', expected: '/classes' },
    { role: 'advisor', expected: '/students' },
    { role: 'cashier', expected: '/payments/new' },
  ];

  for (const item of defaultExpectations) {
    assert.equal(resolvePostLoginRedirect(item.role), item.expected);
    assert.equal(resolvePostLoginRedirect(item.role, ''), item.expected);
  }

  // Cho phép ?next= thuộc quyền của vai trò kèm query string
  assert.equal(
    resolvePostLoginRedirect('advisor', '/students?page=2'),
    '/students?page=2'
  );
  assert.equal(
    resolvePostLoginRedirect('cashier', '/balances?status=unpaid'),
    '/balances?status=unpaid'
  );

  // ?next= nằm ngoài quyền vai trò -> quay về trang mặc định của vai trò
  assert.equal(
    resolvePostLoginRedirect('cashier', '/admin/accounts'),
    '/payments/new'
  );
  assert.equal(
    resolvePostLoginRedirect('academic', '/payments/new'),
    '/classes'
  );

  // Chặn vòng lặp /login, /forbidden và open redirect
  for (const unsafeNext of [
    '/login',
    '/login?next=/students',
    '/forbidden',
    'https://evil.example/steal',
    '//evil.example/steal',
    '/\\evil.example',
    '/students\r\nLocation: https://evil.example',
  ]) {
    assert.equal(
      resolvePostLoginRedirect('advisor', unsafeNext),
      '/students',
      `Không được chấp nhận next=${unsafeNext}`
    );
  }
});

// ---------------------------------------------------------------------------
// 3. Đăng nhập qua Supabase Auth + kiểm tra profiles (signInWithEmailPassword)
// ---------------------------------------------------------------------------

test('signInWithEmailPassword: đăng nhập thành công cho đủ 4 vai trò nội bộ', async () => {
  const cases: Array<{
    role: UserRole;
    email: string;
    fullName: string;
    expectedRedirect: string;
  }> = [
    {
      role: 'admin',
      email: 'admin@globallink.edu.vn',
      fullName: 'Nguyễn Quản Trị',
      expectedRedirect: '/admin/accounts',
    },
    {
      role: 'academic',
      email: 'academic@globallink.edu.vn',
      fullName: 'Trần Học Vụ',
      expectedRedirect: '/classes',
    },
    {
      role: 'advisor',
      email: 'advisor@globallink.edu.vn',
      fullName: 'Lê Tư Vấn',
      expectedRedirect: '/students',
    },
    {
      role: 'cashier',
      email: 'cashier@globallink.edu.vn',
      fullName: 'Phạm Thu Ngân',
      expectedRedirect: '/payments/new',
    },
  ];

  for (const item of cases) {
    const { supabase, signOutCalls } = createMockLoginClient({
      signInResult: {
        data: { user: { id: `id-${item.role}`, email: item.email } },
        error: null,
      },
      profile: {
        id: `id-${item.role}`,
        full_name: item.fullName,
        role: item.role,
        is_active: true,
      },
    });

    const res = await signInWithEmailPassword(supabase, {
      email: item.email,
      password: 'GlobalLink@2026',
    });

    assert.equal(signOutCalls.length, 0);
    assert.deepEqual(res, {
      user: {
        id: `id-${item.role}`,
        email: item.email,
        fullName: item.fullName,
        role: item.role,
        isActive: true,
      },
      redirectTo: item.expectedRedirect,
    });
  }
});

test('signInWithEmailPassword: xử lý sai thông tin, tài khoản bị khóa, hết hạn mức và lỗi DB', async () => {
  // Sai mật khẩu / thông tin đăng nhập
  const wrongCreds = createMockLoginClient({
    signInResult: {
      data: { user: null },
      error: {
        status: 400,
        code: 'invalid_credentials',
        message: 'Invalid login credentials',
      },
    },
  });
  await assert.rejects(
    () =>
      signInWithEmailPassword(wrongCreds.supabase, {
        email: 'advisor@globallink.edu.vn',
        password: 'wrong',
      }),
    (err: unknown) =>
      err instanceof AuthServiceError &&
      err.code === 'UNAUTHORIZED' &&
      err.overrideMessage === INVALID_CREDENTIALS_MESSAGE
  );

  // Bị khóa (banned ở Supabase Auth)
  const bannedAuth = createMockLoginClient({
    signInResult: {
      data: { user: null },
      error: {
        status: 400,
        code: 'user_banned',
        message: 'User is banned',
      },
    },
  });
  await assert.rejects(
    () =>
      signInWithEmailPassword(bannedAuth.supabase, {
        email: 'locked@globallink.edu.vn',
        password: 'GlobalLink@2026',
      }),
    (err: unknown) =>
      err instanceof AuthServiceError &&
      err.code === 'FORBIDDEN' &&
      err.overrideMessage === INACTIVE_ACCOUNT_MESSAGE
  );

  // Giới hạn tần suất (429)
  const rateLimited = createMockLoginClient({
    signInResult: {
      data: { user: null },
      error: { status: 429, code: 'over_request_rate_limit', message: 'Too many requests' },
    },
  });
  await assert.rejects(
    () =>
      signInWithEmailPassword(rateLimited.supabase, {
        email: 'advisor@globallink.edu.vn',
        password: 'GlobalLink@2026',
      }),
    (err: unknown) => err instanceof AuthServiceError && err.code === 'RATE_LIMITED'
  );

  // Tài khoản profiles.is_active = false -> phải signOut cục bộ để không giữ cookie
  const inactiveProfile = createMockLoginClient({
    signInResult: {
      data: { user: { id: 'u-locked', email: 'locked@globallink.edu.vn' } },
      error: null,
    },
    profile: {
      id: 'u-locked',
      full_name: 'Tài khoản khóa',
      role: 'advisor',
      is_active: false,
    },
  });
  await assert.rejects(
    () =>
      signInWithEmailPassword(inactiveProfile.supabase, {
        email: 'locked@globallink.edu.vn',
        password: 'GlobalLink@2026',
      }),
    (err: unknown) =>
      err instanceof AuthServiceError &&
      err.code === 'FORBIDDEN' &&
      err.overrideMessage === INACTIVE_ACCOUNT_MESSAGE
  );
  assert.deepEqual(inactiveProfile.signOutCalls, [{ scope: 'local' }]);

  // Thiếu hồ sơ profiles -> signOut cục bộ + 403
  const missingProfile = createMockLoginClient({
    signInResult: {
      data: { user: { id: 'u-orphan', email: 'orphan@globallink.edu.vn' } },
      error: null,
    },
    profile: null,
  });
  await assert.rejects(
    () =>
      signInWithEmailPassword(missingProfile.supabase, {
        email: 'orphan@globallink.edu.vn',
        password: 'GlobalLink@2026',
      }),
    (err: unknown) =>
      err instanceof AuthServiceError &&
      err.code === 'FORBIDDEN' &&
      err.overrideMessage === INACTIVE_ACCOUNT_MESSAGE
  );
  assert.deepEqual(missingProfile.signOutCalls, [{ scope: 'local' }]);

  // Lỗi DB khi đọc profiles -> signOut cục bộ + 500
  const dbError = createMockLoginClient({
    signInResult: {
      data: { user: { id: 'u-err', email: 'err@globallink.edu.vn' } },
      error: null,
    },
    profileError: { message: 'db timeout' },
  });
  await assert.rejects(
    () =>
      signInWithEmailPassword(dbError.supabase, {
        email: 'err@globallink.edu.vn',
        password: 'GlobalLink@2026',
      }),
    (err: unknown) => err instanceof AuthServiceError && err.code === 'INTERNAL_ERROR'
  );
  assert.deepEqual(dbError.signOutCalls, [{ scope: 'local' }]);
});

// ---------------------------------------------------------------------------
// 4. Đăng xuất (signOutCurrentSession)
// ---------------------------------------------------------------------------

test('signOutCurrentSession: đăng xuất scope local, idempotent khi thiếu phiên và báo lỗi 500 khi lỗi hệ thống', async () => {
  const normal = createMockLoginClient({ signOutResult: { error: null } });
  const okRes = await signOutCurrentSession(normal.supabase);
  assert.deepEqual(okRes, { loggedOut: true });
  assert.deepEqual(normal.signOutCalls, [{ scope: 'local' }]);

  const missingSession = createMockLoginClient({
    signOutResult: { error: { name: 'AuthSessionMissingError', status: 400 } },
  });
  const missingRes = await signOutCurrentSession(missingSession.supabase);
  assert.deepEqual(missingRes, { loggedOut: true });

  const serverFailure = createMockLoginClient({
    signOutResult: { error: { name: 'AuthApiError', status: 500 } },
  });
  await assert.rejects(
    () => signOutCurrentSession(serverFailure.supabase),
    (err: unknown) => err instanceof AuthServiceError && err.code === 'INTERNAL_ERROR'
  );
});

// ---------------------------------------------------------------------------
// 5. Kiểm tra hợp đồng tĩnh API routes, giao diện đăng nhập & Header
// ---------------------------------------------------------------------------

test('GL-29 hợp đồng tĩnh: /api/auth/login, /api/auth/logout, LoginForm và Header', () => {
  const loginRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/auth/login/route.ts'),
    'utf8'
  );
  const logoutRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/auth/logout/route.ts'),
    'utf8'
  );
  assert.doesNotMatch(loginRoute, /apiNotImplemented/);
  assert.doesNotMatch(logoutRoute, /apiNotImplemented/);
  assert.match(loginRoute, /Cache-Control/);
  assert.match(loginRoute, /no-store/);
  assert.match(logoutRoute, /Cache-Control/);
  assert.match(logoutRoute, /no-store/);

  const loginPage = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(auth)/login/page.tsx'),
    'utf8'
  );
  const loginForm = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/auth/LoginForm.tsx'),
    'utf8'
  );
  assert.doesNotMatch(loginPage, /giảng viên/i);
  assert.doesNotMatch(loginForm, /giảng viên/i);
  assert.match(loginForm, /nhân viên học vụ/);
  assert.doesNotMatch(loginForm, /đăng ký tài khoản|tự đăng ký|href="\/register"|href="\/signup"/i);
  assert.match(loginForm, /\/api\/auth\/login/);

  const header = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/layout/Header.tsx'),
    'utf8'
  );
  assert.match(header, /\/api\/auth\/logout/);
});

test('GL-72 hợp đồng tĩnh: Header và LoginForm điều hướng toàn trang và dọn trạng thái Activity', () => {
  const header = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/layout/Header.tsx'),
    'utf8'
  );
  assert.match(header, /window\.location\.replace\(['"]\/login['"]\)/);
  assert.doesNotMatch(header, /router\.replace\(['"]\/login['"]\)/);
  assert.match(header, /useLayoutEffect\(/);
  assert.match(header, /setIsLoggingOut\(false\)/);

  const loginForm = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/auth/LoginForm.tsx'),
    'utf8'
  );
  assert.match(loginForm, /window\.location\.replace\(/);
  assert.doesNotMatch(loginForm, /router\.replace\(/);
  assert.match(loginForm, /useLayoutEffect\(/);
  assert.match(loginForm, /setIsSubmitting\(false\)/);
  assert.match(loginForm, /setPassword\(['"]['"]\)/);
});
