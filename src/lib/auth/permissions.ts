import type { UserRole } from '@/types/database';

export const USER_ROLES = ['admin', 'academic', 'advisor', 'cashier'] as const;

export function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === 'string' &&
    (USER_ROLES as readonly string[]).includes(value)
  );
}

/**
 * Ma trận phân quyền tầng API theo GL-61 §2.2.2 và GL-63 §7.2.
 */
export const API_ROLE_MATRIX = {
  meRead: ['admin', 'academic', 'advisor', 'cashier'],
  accountsManage: ['admin'],
  catalogRead: ['admin', 'academic', 'advisor'],
  catalogWrite: ['academic'],
  studentsRead: ['academic', 'advisor', 'cashier'],
  studentsWrite: ['advisor'],
  guardiansRead: ['academic', 'advisor'],
  guardiansWrite: ['advisor'],
  enrollmentsRead: ['academic', 'advisor', 'cashier'],
  enrollmentsWrite: ['advisor'],
  paymentsRead: ['cashier'],
  paymentsWrite: ['cashier'],
  balancesRead: ['advisor', 'cashier'],
  consultationsRead: ['admin', 'advisor'],
  consultationsWrite: ['advisor'],
} as const satisfies Record<string, readonly UserRole[]>;

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Quản trị viên',
  academic: 'Học vụ',
  advisor: 'Tư vấn',
  cashier: 'Thu ngân',
};

export const DEFAULT_ROUTE_BY_ROLE: Record<UserRole, string> = {
  admin: '/admin/accounts',
  academic: '/classes',
  advisor: '/students',
  cashier: '/payments/new',
};

export type NavItemKey =
  | 'accounts'
  | 'courses'
  | 'teachers'
  | 'classes'
  | 'students'
  | 'enrollmentsNew'
  | 'enrollments'
  | 'paymentsNew'
  | 'payments'
  | 'balances'
  | 'consultations';

export interface NavItemDefinition {
  key: NavItemKey;
  href: string;
  label: string;
  roles: readonly UserRole[];
  roleLabels?: Partial<Record<UserRole, string>>;
}

export const NAV_ITEMS: readonly NavItemDefinition[] = [
  {
    key: 'accounts',
    href: '/admin/accounts',
    label: 'Tài khoản',
    roles: ['admin'],
  },
  {
    key: 'students',
    href: '/students',
    label: 'Học viên',
    roles: ['academic', 'advisor', 'cashier'],
    roleLabels: {
      academic: 'Học viên (xem)',
      advisor: 'Học viên',
      cashier: 'Tra cứu học viên',
    },
  },
  {
    key: 'enrollmentsNew',
    href: '/enrollments/new',
    label: 'Đăng ký lớp',
    roles: ['advisor'],
  },
  {
    key: 'paymentsNew',
    href: '/payments/new',
    label: 'Lập phiếu thu',
    roles: ['cashier'],
  },
  {
    key: 'payments',
    href: '/payments',
    label: 'Danh sách phiếu thu',
    roles: ['cashier'],
  },
  {
    key: 'balances',
    href: '/balances',
    label: 'Công nợ',
    roles: ['advisor', 'cashier'],
    roleLabels: {
      advisor: 'Công nợ (xem)',
      cashier: 'Công nợ',
    },
  },
  {
    key: 'consultations',
    href: '/consultations',
    label: 'Yêu cầu tư vấn',
    roles: ['admin', 'advisor'],
    roleLabels: {
      admin: 'Yêu cầu tư vấn (xem)',
      advisor: 'Yêu cầu tư vấn',
    },
  },
  {
    key: 'courses',
    href: '/courses',
    label: 'Khóa học',
    roles: ['admin', 'academic', 'advisor'],
    roleLabels: {
      admin: 'Khóa học (xem)',
      academic: 'Khóa học',
      advisor: 'Khóa học (xem)',
    },
  },
  {
    key: 'teachers',
    href: '/teachers',
    label: 'Giáo viên',
    roles: ['admin', 'academic', 'advisor'],
    roleLabels: {
      admin: 'Giáo viên (xem)',
      academic: 'Giáo viên',
      advisor: 'Giáo viên (xem)',
    },
  },
  {
    key: 'classes',
    href: '/classes',
    label: 'Lớp học',
    roles: ['admin', 'academic', 'advisor'],
    roleLabels: {
      admin: 'Lớp học (xem)',
      academic: 'Lớp học',
      advisor: 'Lớp học (xem)',
    },
  },
  {
    key: 'enrollments',
    href: '/enrollments',
    label: 'Danh sách đăng ký',
    roles: ['academic', 'advisor', 'cashier'],
    roleLabels: {
      academic: 'Đăng ký (xem)',
      advisor: 'Danh sách đăng ký',
      cashier: 'Đăng ký (xem)',
    },
  },
];

export interface RouteRule {
  prefix: string;
  roles: readonly UserRole[];
}

/**
 * Thứ tự ưu tiên prefix dài hơn đứng trước để khớp chính xác các đường dẫn con
 * như `/enrollments/new` trước `/enrollments`, `/payments/new` trước `/payments`.
 */
export const ROUTE_RULES: readonly RouteRule[] = [
  { prefix: '/forbidden', roles: ['admin', 'academic', 'advisor', 'cashier'] },
  { prefix: '/admin/accounts', roles: ['admin'] },
  { prefix: '/courses', roles: ['admin', 'academic', 'advisor'] },
  { prefix: '/teachers', roles: ['admin', 'academic', 'advisor'] },
  { prefix: '/classes', roles: ['admin', 'academic', 'advisor'] },
  { prefix: '/students', roles: ['academic', 'advisor', 'cashier'] },
  { prefix: '/enrollments/new', roles: ['advisor'] },
  { prefix: '/enrollments', roles: ['academic', 'advisor', 'cashier'] },
  { prefix: '/payments/new', roles: ['cashier'] },
  { prefix: '/payments', roles: ['cashier'] },
  { prefix: '/balances', roles: ['advisor', 'cashier'] },
  { prefix: '/consultations', roles: ['admin', 'advisor'] },
];

export function canAccessRoute(role: UserRole, pathname: string): boolean {
  const matchedRule = ROUTE_RULES.find(
    (rule) => pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)
  );
  if (!matchedRule) {
    return false;
  }
  return matchedRule.roles.includes(role);
}

const MENU_ORDER_BY_ROLE: Record<UserRole, readonly NavItemKey[]> = {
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

export interface RoleNavItem {
  key: NavItemKey;
  href: string;
  label: string;
}

export interface PageBreadcrumb {
  section: string;
  title: string;
}

export function isNavItemActive(
  pathname: string,
  item: Pick<RoleNavItem, 'href'>,
  visibleItems: readonly Pick<RoleNavItem, 'href'>[]
): boolean {
  const hasMoreSpecificMatch = visibleItems.some(
    (other) =>
      other.href !== item.href &&
      other.href.startsWith(`${item.href}/`) &&
      (pathname === other.href || pathname.startsWith(`${other.href}/`))
  );

  return (
    !hasMoreSpecificMatch &&
    (pathname === item.href || pathname.startsWith(`${item.href}/`))
  );
}

export function getPageTitleForPath(
  pathname: string,
  role?: UserRole
): PageBreadcrumb {
  const match = (prefix: string) =>
    pathname === prefix || pathname.startsWith(`${prefix}/`);

  if (match('/admin/accounts')) {
    return { section: 'Quản trị', title: 'Tài khoản & vai trò' };
  }
  if (match('/courses')) {
    return {
      section: 'Đào tạo',
      title: role === 'academic' ? 'Chương trình & khóa học' : 'Khóa học (xem)',
    };
  }
  if (match('/teachers')) {
    return {
      section: 'Đào tạo',
      title: role === 'academic' ? 'Giáo viên' : 'Giáo viên (xem)',
    };
  }
  if (match('/classes')) {
    return {
      section: 'Đào tạo',
      title: role === 'academic' ? 'Lớp học' : 'Lớp học (xem)',
    };
  }
  if (match('/students')) {
    return {
      section: 'Học viên',
      title:
        role === 'cashier'
          ? 'Tra cứu học viên'
          : role === 'academic'
            ? 'Học viên (xem)'
            : 'Hồ sơ học viên',
    };
  }
  if (match('/enrollments/new')) {
    return { section: 'Ghi danh', title: 'Đăng ký lớp học' };
  }
  if (match('/enrollments')) {
    return {
      section: 'Ghi danh',
      title: role === 'advisor' ? 'Danh sách đăng ký' : 'Đăng ký (xem)',
    };
  }
  if (match('/payments/new')) {
    return { section: 'Học phí', title: 'Lập phiếu thu' };
  }
  if (match('/payments')) {
    return { section: 'Học phí', title: 'Danh sách phiếu thu' };
  }
  if (match('/balances')) {
    return {
      section: 'Học phí',
      title: role === 'advisor' ? 'Công nợ (xem)' : 'Tra cứu công nợ',
    };
  }
  if (match('/consultations')) {
    return {
      section: 'Tư vấn',
      title:
        role === 'admin' ? 'Yêu cầu tư vấn (xem)' : 'Xử lý yêu cầu tư vấn',
    };
  }
  if (match('/forbidden')) {
    return { section: 'Hệ thống', title: 'Không có quyền truy cập' };
  }

  return { section: 'Global Link', title: 'Bảng điều khiển' };
}

export function getNavItemsForRole(role: UserRole): RoleNavItem[] {
  const orderedKeys = MENU_ORDER_BY_ROLE[role];
  const itemByKey = new Map(NAV_ITEMS.map((item) => [item.key, item]));

  return orderedKeys.flatMap((key) => {
    const item = itemByKey.get(key);
    if (!item || !item.roles.includes(role)) {
      return [];
    }
    return [
      {
        key: item.key,
        href: item.href,
        label: item.roleLabels?.[role] ?? item.label,
      },
    ];
  });
}
