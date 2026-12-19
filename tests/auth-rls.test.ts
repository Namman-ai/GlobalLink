import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  API_ROLE_MATRIX,
  canAccessRoute,
  isUserRole,
} from '@/lib/auth/permissions';
import {
  AuthError,
  authorizeApiRequest,
  getCurrentSession,
  requireRole,
  requireSession,
  resolveSession,
} from '@/lib/auth/session';
import { buildLoginRedirect, resolveProxyDecision } from '@/proxy';
import type { Profile, UserRole } from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

function createMockAuthClient(options: {
  user?: { id: string; email?: string } | null;
  authError?: unknown;
  profile?: Pick<Profile, 'id' | 'full_name' | 'role' | 'is_active'> | null;
  profileError?: unknown;
}): SupabaseClient {
  const client = {
    auth: {
      async getUser() {
        return {
          data: { user: options.user ?? null },
          error: options.authError ?? null,
        };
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

  return client as unknown as SupabaseClient;
}

// ---------------------------------------------------------------------------
// 1. Kiểm thử phân giải phiên & guard API (session.ts)
// ---------------------------------------------------------------------------

test('resolveSession & getCurrentSession: phân biệt chưa đăng nhập, bị khóa, lỗi DB và hợp lệ', async () => {
  const unauthClient = createMockAuthClient({ user: null });
  assert.deepEqual(await resolveSession(unauthClient), {
    status: 'unauthenticated',
  });
  assert.equal(await getCurrentSession(unauthClient), null);

  const inactiveClient = createMockAuthClient({
    user: { id: 'u-inactive', email: 'locked@globallink.local' },
    profile: {
      id: 'u-inactive',
      full_name: 'Tài khoản khóa',
      role: 'advisor',
      is_active: false,
    },
  });
  assert.deepEqual(await resolveSession(inactiveClient), {
    status: 'inactive',
    userId: 'u-inactive',
    email: 'locked@globallink.local',
  });
  assert.equal(await getCurrentSession(inactiveClient), null);

  const missingProfileClient = createMockAuthClient({
    user: { id: 'u-no-profile', email: 'orphan@globallink.local' },
    profile: null,
  });
  assert.equal((await resolveSession(missingProfileClient)).status, 'inactive');

  const dbErrorClient = createMockAuthClient({
    user: { id: 'u-err', email: 'err@globallink.local' },
    profileError: { message: 'connection failed' },
  });
  assert.equal((await resolveSession(dbErrorClient)).status, 'error');

  const validClient = createMockAuthClient({
    user: { id: 'u-advisor', email: 'advisor@globallink.local' },
    profile: {
      id: 'u-advisor',
      full_name: 'Nguyễn Tư Vấn',
      role: 'advisor',
      is_active: true,
    },
  });
  const resolved = await resolveSession(validClient);
  assert.equal(resolved.status, 'authenticated');
  if (resolved.status === 'authenticated') {
    assert.deepEqual(resolved.session, {
      id: 'u-advisor',
      email: 'advisor@globallink.local',
      fullName: 'Nguyễn Tư Vấn',
      role: 'advisor',
      isActive: true,
    });
  }
});

test('requireSession & requireRole: ném AuthError UNAUTHORIZED / FORBIDDEN đúng quy định', async () => {
  const unauthClient = createMockAuthClient({ user: null });
  await assert.rejects(
    () => requireSession(unauthClient),
    (err: unknown) => err instanceof AuthError && err.code === 'UNAUTHORIZED'
  );

  const inactiveClient = createMockAuthClient({
    user: { id: 'u-inactive', email: 'locked@globallink.local' },
    profile: {
      id: 'u-inactive',
      full_name: 'Locked',
      role: 'admin',
      is_active: false,
    },
  });
  await assert.rejects(
    () => requireSession(inactiveClient),
    (err: unknown) => err instanceof AuthError && err.code === 'FORBIDDEN'
  );

  const academicClient = createMockAuthClient({
    user: { id: 'u-academic', email: 'academic@globallink.local' },
    profile: {
      id: 'u-academic',
      full_name: 'Trần Học Vụ',
      role: 'academic',
      is_active: true,
    },
  });
  await assert.rejects(
    () => requireRole(['admin'], academicClient),
    (err: unknown) => err instanceof AuthError && err.code === 'FORBIDDEN'
  );

  const session = await requireRole(['academic', 'admin'], academicClient);
  assert.equal(session.role, 'academic');
});

test('authorizeApiRequest: trả HTTP 401/403/500 chuẩn ERROR_CATALOG và cho phép khi hợp lệ', async () => {
  const unauthRes = await authorizeApiRequest(
    API_ROLE_MATRIX.meRead,
    createMockAuthClient({ user: null })
  );
  assert.equal(unauthRes.ok, false);
  if (!unauthRes.ok) {
    assert.equal(unauthRes.response.status, 401);
    const json = await unauthRes.response.json();
    assert.equal(json.error.code, 'UNAUTHORIZED');
  }

  const inactiveRes = await authorizeApiRequest(
    API_ROLE_MATRIX.meRead,
    createMockAuthClient({
      user: { id: 'u-1', email: 'locked@globallink.local' },
      profile: {
        id: 'u-1',
        full_name: 'Locked',
        role: 'cashier',
        is_active: false,
      },
    })
  );
  assert.equal(inactiveRes.ok, false);
  if (!inactiveRes.ok) {
    assert.equal(inactiveRes.response.status, 403);
    const json = await inactiveRes.response.json();
    assert.equal(json.error.code, 'FORBIDDEN');
  }

  const dbErrRes = await authorizeApiRequest(
    API_ROLE_MATRIX.meRead,
    createMockAuthClient({
      user: { id: 'u-1', email: 'err@globallink.local' },
      profileError: { message: 'timeout' },
    })
  );
  assert.equal(dbErrRes.ok, false);
  if (!dbErrRes.ok) {
    assert.equal(dbErrRes.response.status, 500);
    const json = await dbErrRes.response.json();
    assert.equal(json.error.code, 'INTERNAL_ERROR');
  }

  // AU04: Tư vấn gọi API Payments -> 403
  const advisorClient = createMockAuthClient({
    user: { id: 'u-adv', email: 'adv@globallink.local' },
    profile: {
      id: 'u-adv',
      full_name: 'Tư vấn',
      role: 'advisor',
      is_active: true,
    },
  });
  const forbiddenRes = await authorizeApiRequest(
    API_ROLE_MATRIX.paymentsRead,
    advisorClient
  );
  assert.equal(forbiddenRes.ok, false);
  if (!forbiddenRes.ok) {
    assert.equal(forbiddenRes.response.status, 403);
  }

  // AU05: Tư vấn gọi API Balances -> ok
  const allowedRes = await authorizeApiRequest(
    API_ROLE_MATRIX.balancesRead,
    advisorClient
  );
  assert.equal(allowedRes.ok, true);
  if (allowedRes.ok) {
    assert.equal(allowedRes.session.role, 'advisor');
  }
});

// ---------------------------------------------------------------------------
// 2. Ma trận phân quyền & Proxy bảo vệ trang nội bộ (permissions.ts, proxy.ts)
// ---------------------------------------------------------------------------

test('permissions: kiểm tra isUserRole, API_ROLE_MATRIX và canAccessRoute theo mục 2.2.2', () => {
  assert.equal(isUserRole('admin'), true);
  assert.equal(isUserRole('academic'), true);
  assert.equal(isUserRole('advisor'), true);
  assert.equal(isUserRole('cashier'), true);
  assert.equal(isUserRole('guest'), false);
  assert.equal(isUserRole(null), false);

  const roles: UserRole[] = ['admin', 'academic', 'advisor', 'cashier'];

  // AU04, AU05, AU06, AU09, AU10 trên API_ROLE_MATRIX
  assert.deepEqual(API_ROLE_MATRIX.accountsManage, ['admin']);
  assert.deepEqual(API_ROLE_MATRIX.paymentsRead, ['cashier']);
  assert.deepEqual(API_ROLE_MATRIX.paymentsWrite, ['cashier']);
  assert.deepEqual(API_ROLE_MATRIX.balancesRead, ['advisor', 'cashier']);
  assert.deepEqual(API_ROLE_MATRIX.consultationsRead, ['admin', 'advisor']);
  assert.deepEqual(API_ROLE_MATRIX.consultationsWrite, ['advisor']);
  assert.deepEqual(API_ROLE_MATRIX.guardiansRead, ['academic', 'advisor']);
  assert.deepEqual(API_ROLE_MATRIX.guardiansWrite, ['advisor']);

  // Kiểm tra truy cập trang theo vai trò
  const expectations: Array<{ path: string; allowed: UserRole[] }> = [
    { path: '/admin/accounts', allowed: ['admin'] },
    { path: '/courses', allowed: ['admin', 'academic', 'advisor'] },
    { path: '/teachers', allowed: ['admin', 'academic', 'advisor'] },
    { path: '/classes', allowed: ['admin', 'academic', 'advisor'] },
    { path: '/students', allowed: ['academic', 'advisor', 'cashier'] },
    { path: '/enrollments/new', allowed: ['advisor'] },
    { path: '/enrollments', allowed: ['academic', 'advisor', 'cashier'] },
    { path: '/payments/new', allowed: ['cashier'] },
    { path: '/payments', allowed: ['cashier'] },
    { path: '/balances', allowed: ['advisor', 'cashier'] },
    { path: '/consultations', allowed: ['admin', 'advisor'] },
    { path: '/forbidden', allowed: ['admin', 'academic', 'advisor', 'cashier'] },
  ];

  for (const item of expectations) {
    for (const role of roles) {
      assert.equal(
        canAccessRoute(role, item.path),
        item.allowed.includes(role),
        `Sai quyền route ${item.path} cho vai trò ${role}`
      );
    }
  }
});

test('proxy: điều hướng /login, /login?error=inactive, /forbidden và allow đúng quy tắc', async () => {
  assert.equal(buildLoginRedirect('/students', '?page=2'), '/login?next=%2Fstudents%3Fpage%3D2');
  assert.equal(buildLoginRedirect('/forbidden', ''), '/login');

  const unauthDecision = await resolveProxyDecision(
    '/payments/new',
    '',
    createMockAuthClient({ user: null })
  );
  assert.deepEqual(unauthDecision, {
    action: 'redirect',
    destination: '/login?next=%2Fpayments%2Fnew',
  });

  const inactiveDecision = await resolveProxyDecision(
    '/students',
    '',
    createMockAuthClient({
      user: { id: 'u-locked', email: 'locked@globallink.local' },
      profile: {
        id: 'u-locked',
        full_name: 'Locked',
        role: 'advisor',
        is_active: false,
      },
    })
  );
  assert.deepEqual(inactiveDecision, {
    action: 'redirect',
    destination: '/login?error=inactive',
  });

  const forbiddenDecision = await resolveProxyDecision(
    '/admin/accounts',
    '',
    createMockAuthClient({
      user: { id: 'u-cashier', email: 'cashier@globallink.local' },
      profile: {
        id: 'u-cashier',
        full_name: 'Thu ngân',
        role: 'cashier',
        is_active: true,
      },
    })
  );
  assert.deepEqual(forbiddenDecision, {
    action: 'redirect',
    destination: '/forbidden',
  });

  const allowDecision = await resolveProxyDecision(
    '/payments/new',
    '',
    createMockAuthClient({
      user: { id: 'u-cashier', email: 'cashier@globallink.local' },
      profile: {
        id: 'u-cashier',
        full_name: 'Thu ngân',
        role: 'cashier',
        is_active: true,
      },
    })
  );
  assert.deepEqual(allowDecision, { action: 'allow' });
});

// ---------------------------------------------------------------------------
// 3. Kiểm tra tĩnh toàn bộ API route nội bộ, SQL migration & config.jsonc
// ---------------------------------------------------------------------------

test('API routes: mọi endpoint nội bộ đều kiểm tra xác thực & vai trò trước khi xử lý', () => {
  const guardedRoutes: Array<{ file: string; matrixKey: string }> = [
    { file: 'src/app/api/me/route.ts', matrixKey: 'API_ROLE_MATRIX.meRead' },
    { file: 'src/app/api/admin/accounts/route.ts', matrixKey: 'API_ROLE_MATRIX.accountsManage' },
    { file: 'src/app/api/admin/accounts/[id]/route.ts', matrixKey: 'API_ROLE_MATRIX.accountsManage' },
    { file: 'src/app/api/programs/route.ts', matrixKey: 'API_ROLE_MATRIX.catalogRead' },
    { file: 'src/app/api/programs/[id]/route.ts', matrixKey: 'API_ROLE_MATRIX.catalogWrite' },
    { file: 'src/app/api/courses/route.ts', matrixKey: 'API_ROLE_MATRIX.catalogRead' },
    { file: 'src/app/api/courses/[id]/route.ts', matrixKey: 'API_ROLE_MATRIX.catalogWrite' },
    { file: 'src/app/api/teachers/route.ts', matrixKey: 'API_ROLE_MATRIX.catalogRead' },
    { file: 'src/app/api/teachers/[id]/route.ts', matrixKey: 'API_ROLE_MATRIX.catalogWrite' },
    { file: 'src/app/api/classes/route.ts', matrixKey: 'API_ROLE_MATRIX.catalogRead' },
    { file: 'src/app/api/classes/[id]/route.ts', matrixKey: 'API_ROLE_MATRIX.catalogRead' },
    { file: 'src/app/api/classes/[id]/status/route.ts', matrixKey: 'API_ROLE_MATRIX.catalogWrite' },
    { file: 'src/app/api/students/route.ts', matrixKey: 'API_ROLE_MATRIX.studentsRead' },
    { file: 'src/app/api/students/[id]/route.ts', matrixKey: 'API_ROLE_MATRIX.studentsRead' },
    { file: 'src/app/api/students/[id]/guardians/route.ts', matrixKey: 'API_ROLE_MATRIX.guardiansRead' },
    { file: 'src/app/api/guardians/[id]/route.ts', matrixKey: 'API_ROLE_MATRIX.guardiansWrite' },
    { file: 'src/app/api/payments/route.ts', matrixKey: 'API_ROLE_MATRIX.paymentsRead' },
    { file: 'src/app/api/balances/route.ts', matrixKey: 'API_ROLE_MATRIX.balancesRead' },
    { file: 'src/app/api/balances/[id]/route.ts', matrixKey: 'API_ROLE_MATRIX.balancesRead' },
    { file: 'src/app/api/consultations/route.ts', matrixKey: 'API_ROLE_MATRIX.consultationsRead' },
    { file: 'src/app/api/consultations/[id]/route.ts', matrixKey: 'API_ROLE_MATRIX.consultationsRead' },
  ];

  for (const route of guardedRoutes) {
    const content = fs.readFileSync(path.join(ROOT_DIR, route.file), 'utf8');
    assert.match(
      content,
      /authorizeApiRequest\(/,
      `${route.file} phải gọi authorizeApiRequest(...)`
    );
    assert.ok(
      content.includes(route.matrixKey),
      `${route.file} phải dùng ${route.matrixKey}`
    );
  }

  // Đảm bảo GET /api/consultations và GET/PATCH /api/consultations/[id] hoàn thiện GL-51, còn POST /api/consultations giữ luồng công khai qua anon client
  const consultationsRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/consultations/route.ts'),
    'utf8'
  );
  assert.match(
    consultationsRoute,
    /export async function GET\(request: Request\) \{[\s\S]*authorizeApiRequest\(API_ROLE_MATRIX\.consultationsRead\)[\s\S]*listConsultations\(/
  );
  assert.match(consultationsRoute, /export async function POST\(request: Request\)/);
  assert.match(consultationsRoute, /createPublicClient\(\)/);
  assert.doesNotMatch(consultationsRoute, /createAdminClient/);
  assert.doesNotMatch(consultationsRoute, /export async function DELETE/);

  const consultationsDetailRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/consultations/[id]/route.ts'),
    'utf8'
  );
  assert.match(
    consultationsDetailRoute,
    /export async function GET\([\s\S]*authorizeApiRequest\(API_ROLE_MATRIX\.consultationsRead\)[\s\S]*getConsultationById\(/
  );
  assert.match(
    consultationsDetailRoute,
    /export async function PATCH\([\s\S]*authorizeApiRequest\(API_ROLE_MATRIX\.consultationsWrite\)[\s\S]*updateConsultation\(/
  );
  assert.doesNotMatch(consultationsDetailRoute, /createAdminClient/);
  assert.doesNotMatch(consultationsDetailRoute, /export async function DELETE/);
});

test('SQL migration GL-30 & supabase/config.jsonc: RLS đủ 12 bảng, 3 view nội bộ & tắt đăng ký công khai', () => {
  const sqlPath = path.join(
    ROOT_DIR,
    'supabase/migrations/20261218100000_gl30_rls_and_internal_views.sql'
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');

  const tables = [
    'profiles',
    'programs',
    'courses',
    'teachers',
    'classes',
    'students',
    'guardians',
    'enrollments',
    'payments',
    'chat_sessions',
    'chat_messages',
    'consult_requests',
  ];

  for (const table of tables) {
    assert.match(
      sql,
      new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`),
      `Thiếu ENABLE ROW LEVEL SECURITY cho bảng ${table}`
    );
  }

  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.is_active_role\(p_roles TEXT\[\]\)[\s\S]*SECURITY DEFINER[\s\S]*SET search_path = ''/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.current_user_role\(\)[\s\S]*SECURITY DEFINER[\s\S]*SET search_path = ''/);

  // 3 view nội bộ có security_barrier và kiểm tra vai trò
  for (const viewName of ['cashier_students', 'class_seats', 'enrollment_balances']) {
    assert.match(
      sql,
      new RegExp(`CREATE VIEW public\\.${viewName}[\\s\\S]*WITH \\(security_barrier = true\\)`),
      `View ${viewName} thiếu security_barrier = true`
    );
    assert.match(
      sql,
      new RegExp(`REVOKE ALL ON public\\.cashier_students, public\\.class_seats, public\\.enrollment_balances FROM PUBLIC, anon;`)
    );
  }

  // Kiểm tra tắt đăng ký công khai trong supabase/config.jsonc (NFR01)
  const configText = fs.readFileSync(
    path.join(ROOT_DIR, 'supabase/config.jsonc'),
    'utf8'
  );
  assert.match(configText, /"enable_signup":\s*false/);
});
