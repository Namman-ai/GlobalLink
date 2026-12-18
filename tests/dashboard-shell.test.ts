import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_ROUTE_BY_ROLE,
  NAV_ITEMS,
  USER_ROLES,
  canAccessRoute,
  getNavItemsForRole,
  getPageTitleForPath,
  isNavItemActive,
} from '@/lib/auth/permissions';
import { resolveDashboardAccess } from '@/lib/auth/session';
import type { UserRole } from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

// ---------------------------------------------------------------------------
// 1. Menu điều hướng theo vai trò (getNavItemsForRole & isNavItemActive)
// ---------------------------------------------------------------------------

test('getNavItemsForRole: đúng danh sách, đúng thứ tự và đồng nhất với canAccessRoute cho đủ 4 vai trò', () => {
  const expectedKeysByRole: Record<UserRole, string[]> = {
    admin: ['accounts', 'courses', 'teachers', 'classes', 'consultations'],
    academic: ['courses', 'teachers', 'classes', 'students', 'enrollments'],
    advisor: [
      'students',
      'enrollmentsNew',
      'enrollments',
      'balances',
      'consultations',
      'courses',
      'teachers',
      'classes',
    ],
    cashier: ['paymentsNew', 'payments', 'balances', 'students', 'enrollments'],
  };

  for (const role of USER_ROLES) {
    const items = getNavItemsForRole(role);
    assert.deepEqual(
      items.map((item) => item.key),
      expectedKeysByRole[role],
      `Sai danh sách menu của vai trò ${role}`
    );

    for (const item of items) {
      assert.equal(
        canAccessRoute(role, item.href),
        true,
        `Mục menu ${item.href} không hợp lệ cho vai trò ${role}`
      );
    }

    const visibleKeys = new Set(items.map((item) => item.key));
    for (const candidate of NAV_ITEMS) {
      if (!candidate.roles.includes(role)) {
        assert.equal(
          visibleKeys.has(candidate.key),
          false,
          `Vai trò ${role} không được thấy mục ${candidate.key}`
        );
      }
    }
  }

  // Kiểm tra nhãn phân biệt xem vs thao tác của Thu ngân và Tư vấn
  const cashierLabels = Object.fromEntries(
    getNavItemsForRole('cashier').map((item) => [item.key, item.label])
  );
  assert.equal(cashierLabels.paymentsNew, 'Lập phiếu thu');
  assert.equal(cashierLabels.payments, 'Danh sách phiếu thu');
  assert.equal(cashierLabels.students, 'Tra cứu học viên');
  assert.equal(cashierLabels.enrollments, 'Đăng ký (xem)');

  const adminLabels = Object.fromEntries(
    getNavItemsForRole('admin').map((item) => [item.key, item.label])
  );
  assert.equal(adminLabels.consultations, 'Yêu cầu tư vấn (xem)');
});

test('isNavItemActive: khớp chính xác đường dẫn con /enrollments/new, /payments/new và /forbidden', () => {
  const advisorItems = getNavItemsForRole('advisor');
  const enrollmentsNewItem = advisorItems.find((i) => i.key === 'enrollmentsNew')!;
  const enrollmentsListItem = advisorItems.find((i) => i.key === 'enrollments')!;
  const studentsItem = advisorItems.find((i) => i.key === 'students')!;

  assert.equal(isNavItemActive('/enrollments/new', enrollmentsNewItem, advisorItems), true);
  assert.equal(isNavItemActive('/enrollments/new', enrollmentsListItem, advisorItems), false);
  assert.equal(isNavItemActive('/enrollments', enrollmentsListItem, advisorItems), true);
  assert.equal(isNavItemActive('/enrollments', enrollmentsNewItem, advisorItems), false);
  assert.equal(isNavItemActive('/students/hv-001', studentsItem, advisorItems), true);
  assert.equal(isNavItemActive('/forbidden', studentsItem, advisorItems), false);

  const cashierItems = getNavItemsForRole('cashier');
  const paymentsNewItem = cashierItems.find((i) => i.key === 'paymentsNew')!;
  const paymentsListItem = cashierItems.find((i) => i.key === 'payments')!;

  assert.equal(isNavItemActive('/payments/new', paymentsNewItem, cashierItems), true);
  assert.equal(isNavItemActive('/payments/new', paymentsListItem, cashierItems), false);
  assert.equal(isNavItemActive('/payments', paymentsListItem, cashierItems), true);
  assert.equal(isNavItemActive('/payments', paymentsNewItem, cashierItems), false);
});

// ---------------------------------------------------------------------------
// 2. Breadcrumb tiêu đề theo route & vai trò (getPageTitleForPath)
// ---------------------------------------------------------------------------

test('getPageTitleForPath: trả section & title chính xác theo tuyến đường và vai trò', () => {
  assert.deepEqual(getPageTitleForPath('/admin/accounts', 'admin'), {
    section: 'Quản trị',
    title: 'Tài khoản & vai trò',
  });
  assert.deepEqual(getPageTitleForPath('/classes', 'academic'), {
    section: 'Đào tạo',
    title: 'Lớp học',
  });
  assert.deepEqual(getPageTitleForPath('/classes', 'advisor'), {
    section: 'Đào tạo',
    title: 'Lớp học (xem)',
  });
  assert.deepEqual(getPageTitleForPath('/students', 'cashier'), {
    section: 'Học viên',
    title: 'Tra cứu học viên',
  });
  assert.deepEqual(getPageTitleForPath('/enrollments/new', 'advisor'), {
    section: 'Ghi danh',
    title: 'Đăng ký lớp học',
  });
  assert.deepEqual(getPageTitleForPath('/payments/new', 'cashier'), {
    section: 'Học phí',
    title: 'Lập phiếu thu',
  });
  assert.deepEqual(getPageTitleForPath('/payments', 'cashier'), {
    section: 'Học phí',
    title: 'Danh sách phiếu thu',
  });
  assert.deepEqual(getPageTitleForPath('/consultations', 'admin'), {
    section: 'Tư vấn',
    title: 'Yêu cầu tư vấn (xem)',
  });
  assert.deepEqual(getPageTitleForPath('/forbidden', 'cashier'), {
    section: 'Hệ thống',
    title: 'Không có quyền truy cập',
  });
});

// ---------------------------------------------------------------------------
// 3. Phân giải truy cập DashboardLayout (resolveDashboardAccess)
// ---------------------------------------------------------------------------

test('resolveDashboardAccess: ánh xạ 4 trạng thái SessionResolution sang allow / redirect / error', () => {
  const sessionUser = {
    id: 'u-1',
    email: 'cashier@globallink.edu.vn',
    fullName: 'Phạm Thu Ngân',
    role: 'cashier' as const,
    isActive: true,
  };

  assert.deepEqual(
    resolveDashboardAccess({
      status: 'authenticated',
      session: sessionUser,
      supabase: {} as never,
    }),
    { status: 'allow', session: sessionUser }
  );

  assert.deepEqual(
    resolveDashboardAccess({ status: 'unauthenticated' }),
    { status: 'redirect', destination: '/login' }
  );

  assert.deepEqual(
    resolveDashboardAccess({
      status: 'inactive',
      userId: 'u-2',
      email: 'locked@globallink.edu.vn',
    }),
    { status: 'redirect', destination: '/login?error=inactive' }
  );

  const errDecision = resolveDashboardAccess({
    status: 'error',
    error: new Error('db failure'),
  });
  assert.equal(errDecision.status, 'error');
  if (errDecision.status === 'error') {
    assert.ok(errDecision.message.length > 0);
  }
});

// ---------------------------------------------------------------------------
// 4. Hợp đồng tĩnh GL-33: Layout thật, không hardcode admin, UI dùng chung & trang chủ
// ---------------------------------------------------------------------------

test('GL-33 hợp đồng tĩnh: dashboard layout, Sidebar, Header, /forbidden, homepage và src/components/ui', () => {
  const dashboardLayout = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/layout.tsx'),
    'utf8'
  );
  assert.match(dashboardLayout, /export const instant = false;/);
  assert.match(dashboardLayout, /resolveSession\(/);
  assert.match(dashboardLayout, /resolveDashboardAccess\(/);
  assert.match(dashboardLayout, /<DashboardShell session=\{access\.session\}>/);
  assert.doesNotMatch(dashboardLayout, /role="admin"/);
  assert.doesNotMatch(dashboardLayout, /userName="Quản trị viên"/);

  const sidebar = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/layout/Sidebar.tsx'),
    'utf8'
  );
  assert.doesNotMatch(sidebar, /role\s*=\s*'admin'/);
  assert.match(sidebar, /isNavItemActive/);
  assert.match(sidebar, /DEFAULT_ROUTE_BY_ROLE/);
  assert.match(sidebar, /aria-modal="true"/);

  const header = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/layout/Header.tsx'),
    'utf8'
  );
  assert.doesNotMatch(header, /role\s*=\s*'admin'/);
  assert.doesNotMatch(header, /userName\s*=\s*'Quản trị viên'/);
  assert.match(header, /\/api\/auth\/logout/);
  assert.match(header, /getPageTitleForPath/);

  const forbiddenView = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/layout/ForbiddenView.tsx'),
    'utf8'
  );
  assert.match(forbiddenView, /useDashboardSession/);
  assert.match(forbiddenView, /DEFAULT_ROUTE_BY_ROLE/);
  assert.match(forbiddenView, /ROLE_LABELS/);
  for (const role of USER_ROLES) {
    assert.ok(DEFAULT_ROUTE_BY_ROLE[role]);
  }

  const homePage = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/page.tsx'),
    'utf8'
  );
  assert.doesNotMatch(homePage, /giảng viên/i);
  assert.match(homePage, /nhân viên học vụ/);
  assert.doesNotMatch(homePage, /href="\/courses"/);
  assert.match(homePage, /href="\/tu-van"/);
  assert.match(homePage, /href="\/login"/);

  const uiIndex = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/ui/index.ts'),
    'utf8'
  );
  assert.match(uiIndex, /UI_COMPONENTS_STATUS = 'ready'/);
  for (const exportedName of [
    'AlertBanner',
    'Badge',
    'Button',
    'ConfirmDialog',
    'DataTable',
    'TableScrollContainer',
    'EmptyState',
    'FormField',
    'TextInput',
    'SelectInput',
    'TextareaInput',
    'LoadingState',
    'TableSkeleton',
    'PageHeader',
  ]) {
    assert.ok(
      uiIndex.includes(exportedName),
      `src/components/ui/index.ts phải export ${exportedName}`
    );
  }
});
