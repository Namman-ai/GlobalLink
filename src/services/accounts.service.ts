import type { UserRole } from '@/types/database';
import { createAdminClient } from '@/lib/supabase/admin';

const ALLOWED_ROLES: readonly UserRole[] = ['admin', 'academic', 'advisor', 'cashier'];
const LOCK_DURATION = '876000h';

export interface AccountRecord {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export class AccountsServiceError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = 'AccountsServiceError';
  }
}

function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && ALLOWED_ROLES.includes(value as UserRole);
}

function mapAccount(user: any, profile: any): AccountRecord {
  return {
    id: user.id,
    email: user.email ?? '',
    fullName: profile.full_name,
    role: profile.role,
    isActive: profile.is_active && !user.banned_until,
    createdAt: user.created_at,
  };
}

/** Chỉ gọi từ API sau khi Route Handler đã xác nhận vai trò Admin. */
export async function listAccounts(page: number, pageSize: number, search: string) {
  const admin = createAdminClient();
  const { data: usersData, error: usersError } = await admin.auth.admin.listUsers({
    page,
    perPage: pageSize,
  });
  if (usersError) throw new AccountsServiceError(usersError.message, 500);

  const users = usersData.users;
  const ids = users.map((user) => user.id);
  if (ids.length === 0) return { items: [], pagination: { page, pageSize, total: 0, totalPages: 0 } };

  let query = admin.from('profiles').select('id, full_name, role, is_active').in('id', ids);
  if (search) query = query.ilike('full_name', `%${search.replace(/[%_]/g, '')}%`);
  const { data: profiles, error: profilesError } = await query;
  if (profilesError) throw new AccountsServiceError(profilesError.message, 500);

  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const items = users.flatMap((user) => {
    const profile = profileById.get(user.id);
    return profile ? [mapAccount(user, profile)] : [];
  });
  return {
    items,
    pagination: {
      page,
      pageSize,
      total: items.length,
      totalPages: items.length === 0 ? 0 : Math.ceil(items.length / pageSize),
    },
  };
}

export async function createAccount(input: {
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
}) {
  if (!isUserRole(input.role)) throw new AccountsServiceError('Vai trò không hợp lệ.');
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.fullName.trim(), role: input.role },
  });
  if (error || !data.user) throw new AccountsServiceError(error?.message ?? 'Không tạo được tài khoản.', 400);

  const { error: profileError } = await admin.from('profiles').insert({
    id: data.user.id,
    full_name: input.fullName.trim(),
    role: input.role,
    is_active: true,
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw new AccountsServiceError(profileError.message, 500);
  }
  return { id: data.user.id, email: data.user.email, fullName: input.fullName.trim(), role: input.role, isActive: true };
}

export async function setAccountActive(id: string, isActive: boolean) {
  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, full_name, role, is_active')
    .eq('id', id)
    .maybeSingle();
  if (profileError) throw new AccountsServiceError(profileError.message, 500);
  if (!profile) throw new AccountsServiceError('Không tìm thấy tài khoản.', 404);
  if (profile.role === 'admin' && !isActive) {
    throw new AccountsServiceError('Không thể khóa tài khoản Admin tại chức năng này.', 400);
  }

  const { error: authError } = await admin.auth.admin.updateUserById(id, {
    ban_duration: isActive ? 'none' : LOCK_DURATION,
  });
  if (authError) throw new AccountsServiceError(authError.message, 500);

  const { error: updateError } = await admin.from('profiles').update({ is_active: isActive }).eq('id', id);
  if (updateError) {
    // Giữ trạng thái nhất quán nếu cập nhật hồ sơ thất bại.
    await admin.auth.admin.updateUserById(id, { ban_duration: isActive ? LOCK_DURATION : 'none' });
    throw new AccountsServiceError(updateError.message, 500);
  }
  return { id, isActive };
}
