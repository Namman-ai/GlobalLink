import type { SupabaseClient } from '@supabase/supabase-js';
import { isUserRole } from '@/lib/auth/permissions';
import type { SessionUser } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import type { ErrorCode, PaginatedResult, PaginationMeta } from '@/types/api';
import type { UserRole } from '@/types/database';

/**
 * Dịch vụ quản trị tài khoản nội bộ (UC02, FR03, BR01, BR02).
 * Tệp duy nhất trong tầng services được phép dùng `createAdminClient()`
 * (sau khi đã xác nhận vai trò Admin ở Route Handler và defense-in-depth ở service)
 * để tạo tài khoản và đồng bộ khóa/mở khóa (`ban_duration`) qua Supabase Auth Admin API.
 */
export const ACCOUNTS_SERVICE_STATUS = 'ready' as const;

export const LOCK_BAN_DURATION = '876000h' as const;
export const UNLOCK_BAN_DURATION = 'none' as const;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_FULL_NAME_LENGTH = 200;
export const MAX_EMAIL_LENGTH = 254;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERS_PER_PAGE = 200;
const MAX_AUTH_PAGES = 50;

const PROFILE_COLUMNS = 'id, full_name, role, is_active, created_at, updated_at';

export interface AccountRecord {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  last_sign_in_at: string | null;
}

export type AccountListItem = AccountRecord;
export type AccountDetail = AccountRecord;

export interface AccountListSummary {
  totalAccounts: number;
  activeAccounts: number;
  lockedAccounts: number;
}

export interface AccountListResult extends PaginatedResult<AccountListItem> {
  items: AccountListItem[];
  pagination: PaginationMeta;
  summary: AccountListSummary;
}

export type AccountActor = Pick<SessionUser, 'id' | 'role' | 'isActive'>;

export interface CreateAccountInput {
  fullName: string;
  email: string;
  role: UserRole;
  password: string;
}

export interface UpdateAccountInput {
  fullName?: string;
  role?: UserRole;
  isActive?: boolean;
  password?: string;
}

export interface ListAccountsParams {
  page: number;
  pageSize: number;
  search?: string;
  role?: UserRole;
  isActive?: boolean;
}

export type AccountValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export class AccountServiceError extends Error {
  readonly code: ErrorCode;
  readonly overrideMessage?: string;
  readonly field?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'AccountServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

interface RawProfileRow {
  id: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface AuthUserSummary {
  id: string;
  email?: string;
  last_sign_in_at?: string | null;
}

interface ErrorLike {
  code?: string;
  status?: number;
  message?: string;
  details?: string;
}

function failValidation<T>(
  message: string,
  field?: string,
  code: ErrorCode = 'VALIDATION_ERROR'
): AccountValidationResult<T> {
  return { ok: false, code, message, field };
}

function parseJsonObject(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null;
  }
  return body as Record<string, unknown>;
}

function pickField(
  record: Record<string, unknown>,
  snakeKey: string,
  camelKey?: string
): unknown {
  if (record[snakeKey] !== undefined) {
    return record[snakeKey];
  }
  if (camelKey && record[camelKey] !== undefined) {
    return record[camelKey];
  }
  return undefined;
}

function assertAdminActor(actor: AccountActor): void {
  if (!actor || actor.role !== 'admin' || actor.isActive !== true) {
    throw new AccountServiceError(
      'FORBIDDEN',
      'Chỉ quản trị viên đang hoạt động mới được phép quản lý tài khoản'
    );
  }
}

export function parseRoleFilter(
  raw: string | null
): { ok: true; value: UserRole | undefined } | { ok: false } {
  if (raw === null) {
    return { ok: true, value: undefined };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === '' || normalized === 'all') {
    return { ok: true, value: undefined };
  }
  if (isUserRole(normalized)) {
    return { ok: true, value: normalized };
  }
  return { ok: false };
}

export function parseAccountActiveFilter(
  raw: string | null
): { ok: true; value: boolean | undefined } | { ok: false } {
  if (raw === null) {
    return { ok: true, value: undefined };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === '' || normalized === 'all') {
    return { ok: true, value: undefined };
  }
  if (normalized === 'true' || normalized === 'active') {
    return { ok: true, value: true };
  }
  if (
    normalized === 'false' ||
    normalized === 'locked' ||
    normalized === 'inactive'
  ) {
    return { ok: true, value: false };
  }
  return { ok: false };
}

function validateFullName(
  raw: unknown
): AccountValidationResult<string> {
  if (typeof raw !== 'string') {
    return failValidation('Vui lòng nhập họ và tên nhân viên', 'full_name');
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return failValidation('Vui lòng nhập họ và tên nhân viên', 'full_name');
  }
  if (trimmed.length > MAX_FULL_NAME_LENGTH) {
    return failValidation(
      `Họ và tên không được vượt quá ${MAX_FULL_NAME_LENGTH} ký tự`,
      'full_name'
    );
  }
  return { ok: true, data: trimmed };
}

function validateEmail(raw: unknown): AccountValidationResult<string> {
  if (typeof raw !== 'string') {
    return failValidation('Vui lòng nhập email tài khoản hợp lệ', 'email');
  }
  const normalized = raw.trim().toLowerCase();
  if (
    normalized.length === 0 ||
    normalized.length > MAX_EMAIL_LENGTH ||
    !EMAIL_REGEX.test(normalized)
  ) {
    return failValidation(
      'Vui lòng nhập email đầy đủ, ví dụ nhanvien@globallink.edu.vn',
      'email'
    );
  }
  return { ok: true, data: normalized };
}

function validatePassword(raw: unknown): AccountValidationResult<string> {
  if (typeof raw !== 'string' || raw.length === 0) {
    return failValidation('Vui lòng nhập mật khẩu', 'password');
  }
  if (raw.length < MIN_PASSWORD_LENGTH) {
    return failValidation(
      `Mật khẩu phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự`,
      'password'
    );
  }
  if (raw.length > MAX_PASSWORD_LENGTH) {
    return failValidation(
      `Mật khẩu không được vượt quá ${MAX_PASSWORD_LENGTH} ký tự`,
      'password'
    );
  }
  return { ok: true, data: raw };
}

export function validateCreateAccountPayload(
  body: unknown
): AccountValidationResult<CreateAccountInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation('Dữ liệu tạo tài khoản không hợp lệ');
  }

  const fullNameResult = validateFullName(
    pickField(record, 'full_name', 'fullName')
  );
  if (!fullNameResult.ok) {
    return fullNameResult;
  }

  const emailResult = validateEmail(record.email);
  if (!emailResult.ok) {
    return emailResult;
  }

  const rawRole = record.role;
  if (!isUserRole(rawRole)) {
    return failValidation(
      'Vai trò phải thuộc một trong bốn nhóm: Quản trị viên, Học vụ, Tư vấn, Thu ngân',
      'role'
    );
  }

  const passwordResult = validatePassword(record.password);
  if (!passwordResult.ok) {
    return passwordResult;
  }

  return {
    ok: true,
    data: {
      fullName: fullNameResult.data,
      email: emailResult.data,
      role: rawRole,
      password: passwordResult.data,
    },
  };
}

export function validateUpdateAccountPayload(
  body: unknown
): AccountValidationResult<UpdateAccountInput> {
  const record = parseJsonObject(body);
  if (!record) {
    return failValidation('Dữ liệu cập nhật tài khoản không hợp lệ');
  }

  if (record.email !== undefined) {
    return failValidation(
      'Không hỗ trợ đổi email đăng nhập của tài khoản hiện có',
      'email'
    );
  }

  const update: UpdateAccountInput = {};
  let hasAnyField = false;

  const rawFullName = pickField(record, 'full_name', 'fullName');
  if (rawFullName !== undefined) {
    const fullNameResult = validateFullName(rawFullName);
    if (!fullNameResult.ok) {
      return fullNameResult;
    }
    update.fullName = fullNameResult.data;
    hasAnyField = true;
  }

  if (record.role !== undefined) {
    if (!isUserRole(record.role)) {
      return failValidation(
        'Vai trò phải thuộc một trong bốn nhóm: Quản trị viên, Học vụ, Tư vấn, Thu ngân',
        'role'
      );
    }
    update.role = record.role;
    hasAnyField = true;
  }

  const rawIsActive = pickField(record, 'is_active', 'isActive');
  if (rawIsActive !== undefined) {
    if (typeof rawIsActive !== 'boolean') {
      return failValidation(
        'Trạng thái hoạt động tài khoản không hợp lệ',
        'is_active'
      );
    }
    update.isActive = rawIsActive;
    hasAnyField = true;
  }

  if (record.password !== undefined) {
    const passwordResult = validatePassword(record.password);
    if (!passwordResult.ok) {
      return passwordResult;
    }
    update.password = passwordResult.data;
    hasAnyField = true;
  }

  if (!hasAnyField) {
    return failValidation('Không có thông tin hợp lệ nào để cập nhật');
  }

  return { ok: true, data: update };
}

export function mapAccountError(error: unknown): AccountServiceError {
  if (error instanceof AccountServiceError) {
    return error;
  }

  const err = (error && typeof error === 'object' ? error : {}) as ErrorLike;
  const code = typeof err.code === 'string' ? err.code : '';
  const status = typeof err.status === 'number' ? err.status : undefined;
  const message = typeof err.message === 'string' ? err.message : '';
  const details = typeof err.details === 'string' ? err.details : '';
  const combined = `${message} ${details}`;

  if (
    code === 'email_exists' ||
    code === '23505' ||
    /already been registered|already exists|duplicate/i.test(combined)
  ) {
    return new AccountServiceError(
      'CONFLICT',
      'Email tài khoản này đã được cấp. Vui lòng nhập email khác.',
      'email'
    );
  }

  if (
    code === 'weak_password' ||
    /weak.*password|at least \d+ char/i.test(combined)
  ) {
    return new AccountServiceError(
      'VALIDATION_ERROR',
      `Mật khẩu chưa đủ mạnh (tối thiểu ${MIN_PASSWORD_LENGTH} ký tự).`,
      'password'
    );
  }

  if (
    code === 'user_not_found' ||
    code === 'PGRST116' ||
    status === 404
  ) {
    return new AccountServiceError(
      'NOT_FOUND',
      'Không tìm thấy tài khoản nhân viên'
    );
  }

  if (status === 429 || code === 'over_request_rate_limit') {
    return new AccountServiceError('RATE_LIMITED');
  }

  return new AccountServiceError('INTERNAL_ERROR');
}

function isNotFoundAuthError(error: unknown): boolean {
  const err = (error && typeof error === 'object' ? error : {}) as ErrorLike;
  return err.code === 'user_not_found' || err.status === 404;
}

function normalizeAccountRecord(
  profile: RawProfileRow,
  authUser?: AuthUserSummary | null
): AccountRecord {
  const role: UserRole = isUserRole(profile.role) ? profile.role : 'advisor';
  return {
    id: profile.id,
    email: authUser?.email ?? '',
    full_name: profile.full_name,
    role,
    is_active: profile.is_active === true,
    created_at: profile.created_at,
    updated_at: profile.updated_at,
    last_sign_in_at: authUser?.last_sign_in_at ?? null,
  };
}

function getAdminClient(overrideClient?: SupabaseClient): SupabaseClient {
  return overrideClient ?? createAdminClient();
}

async function listAllAuthUsers(
  admin: SupabaseClient
): Promise<Map<string, AuthUserSummary>> {
  const usersById = new Map<string, AuthUserSummary>();

  for (let page = 1; page <= MAX_AUTH_PAGES; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: USERS_PER_PAGE,
    });

    if (error) {
      throw mapAccountError(error);
    }

    const users = data?.users ?? [];
    for (const user of users) {
      usersById.set(user.id, {
        id: user.id,
        email: user.email,
        last_sign_in_at: user.last_sign_in_at ?? null,
      });
    }

    if (users.length < USERS_PER_PAGE) {
      break;
    }
  }

  return usersById;
}

async function countOtherActiveAdmins(
  admin: SupabaseClient,
  excludeUserId: string
): Promise<number> {
  const { data, error } = await admin
    .from('profiles')
    .select('id')
    .eq('role', 'admin')
    .eq('is_active', true)
    .neq('id', excludeUserId);

  if (error) {
    throw mapAccountError(error);
  }

  return (data ?? []).length;
}

/**
 * Lấy danh sách tài khoản nội bộ (kết hợp `profiles` và `auth.users`),
 * kèm thống kê tổng số tài khoản đang hoạt động / đã khóa và phân trang.
 */
export async function listAccounts(
  actor: AccountActor,
  params: ListAccountsParams,
  adminClient?: SupabaseClient
): Promise<AccountListResult> {
  assertAdminActor(actor);
  const admin = getAdminClient(adminClient);

  const [{ data: profilesData, error: profilesError }, authUsersById] =
    await Promise.all([
      admin
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .order('created_at', { ascending: false }),
      listAllAuthUsers(admin),
    ]);

  if (profilesError) {
    throw mapAccountError(profilesError);
  }

  const allProfiles = (profilesData ?? []) as RawProfileRow[];
  const allAccounts = allProfiles.map((profile) =>
    normalizeAccountRecord(profile, authUsersById.get(profile.id))
  );

  let activeAccounts = 0;
  let lockedAccounts = 0;
  for (const account of allAccounts) {
    if (account.is_active) {
      activeAccounts += 1;
    } else {
      lockedAccounts += 1;
    }
  }

  const summary: AccountListSummary = {
    totalAccounts: allAccounts.length,
    activeAccounts,
    lockedAccounts,
  };

  const normalizedSearch = params.search?.trim().toLowerCase() ?? '';
  const filtered = allAccounts.filter((account) => {
    if (params.role && account.role !== params.role) {
      return false;
    }
    if (params.isActive !== undefined && account.is_active !== params.isActive) {
      return false;
    }
    if (normalizedSearch.length > 0) {
      const matchesName = account.full_name
        .toLowerCase()
        .includes(normalizedSearch);
      const matchesEmail = account.email
        .toLowerCase()
        .includes(normalizedSearch);
      if (!matchesName && !matchesEmail) {
        return false;
      }
    }
    return true;
  });

  const safePageSize = Math.max(1, Math.min(100, Math.floor(params.pageSize)));
  const safePage = Math.max(1, Math.floor(params.page));
  const total = filtered.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / safePageSize);
  const start = (safePage - 1) * safePageSize;
  const items = filtered.slice(start, start + safePageSize);

  return {
    items,
    pagination: {
      page: safePage,
      pageSize: safePageSize,
      total,
      totalPages,
    },
    summary,
  };
}

/**
 * Lấy chi tiết một tài khoản nội bộ theo UUID.
 */
export async function getAccountById(
  actor: AccountActor,
  accountId: string,
  adminClient?: SupabaseClient
): Promise<AccountDetail> {
  assertAdminActor(actor);
  const admin = getAdminClient(adminClient);

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', accountId)
    .maybeSingle();

  if (profileError) {
    throw mapAccountError(profileError);
  }

  if (!profile) {
    throw new AccountServiceError(
      'NOT_FOUND',
      'Không tìm thấy tài khoản nhân viên'
    );
  }

  let authUser: AuthUserSummary | null = null;
  const { data: authData, error: authError } =
    await admin.auth.admin.getUserById(accountId);

  if (authError) {
    if (!isNotFoundAuthError(authError)) {
      throw mapAccountError(authError);
    }
  } else if (authData?.user) {
    authUser = {
      id: authData.user.id,
      email: authData.user.email,
      last_sign_in_at: authData.user.last_sign_in_at ?? null,
    };
  }

  return normalizeAccountRecord(profile as RawProfileRow, authUser);
}

/**
 * Tạo tài khoản nội bộ mới trong Supabase Auth và hồ sơ `public.profiles`.
 * Nếu tạo `profiles` thất bại, tự động xóa người dùng vừa tạo ở Auth để tránh dữ liệu mồ côi.
 */
export async function createAccount(
  actor: AccountActor,
  input: CreateAccountInput,
  adminClient?: SupabaseClient
): Promise<AccountDetail> {
  assertAdminActor(actor);
  const admin = getAdminClient(adminClient);

  const { data: createdAuth, error: createAuthError } =
    await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.fullName,
      },
    });

  if (createAuthError) {
    throw mapAccountError(createAuthError);
  }

  const createdUser = createdAuth?.user;
  if (!createdUser?.id) {
    throw new AccountServiceError('INTERNAL_ERROR');
  }

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .insert({
      id: createdUser.id,
      full_name: input.fullName,
      role: input.role,
      is_active: true,
    })
    .select(PROFILE_COLUMNS)
    .single();

  if (profileError || !profile) {
    try {
      await admin.auth.admin.deleteUser(createdUser.id);
    } catch {
      // Giữ nguyên lỗi chính khi rollback tài khoản Auth dự phòng
    }
    throw mapAccountError(profileError ?? new Error('PROFILE_INSERT_FAILED'));
  }

  return normalizeAccountRecord(profile as RawProfileRow, {
    id: createdUser.id,
    email: createdUser.email ?? input.email,
    last_sign_in_at: createdUser.last_sign_in_at ?? null,
  });
}

/**
 * Cập nhật họ tên, vai trò, mật khẩu hoặc khóa/mở khóa tài khoản nội bộ.
 * Chặn tự khóa, tự hạ quyền Admin và khóa/hạ quyền Admin đang hoạt động cuối cùng.
 * Đồng bộ `ban_duration` với `profiles.is_active` kèm rollback bù trừ nếu lỗi ghi DB.
 */
export async function updateAccount(
  actor: AccountActor,
  targetId: string,
  input: UpdateAccountInput,
  adminClient?: SupabaseClient
): Promise<AccountDetail> {
  assertAdminActor(actor);
  const admin = getAdminClient(adminClient);

  const { data: existingData, error: existingError } = await admin
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', targetId)
    .maybeSingle();

  if (existingError) {
    throw mapAccountError(existingError);
  }

  if (!existingData) {
    throw new AccountServiceError(
      'NOT_FOUND',
      'Không tìm thấy tài khoản nhân viên'
    );
  }

  const existing = existingData as RawProfileRow;
  const isSelf = targetId === actor.id;
  const isLocking = input.isActive === false;
  const isDemotingFromAdmin =
    input.role !== undefined && input.role !== 'admin';

  if (isSelf && isLocking) {
    throw new AccountServiceError(
      'CONFLICT',
      'Không thể tự khóa tài khoản quản trị đang đăng nhập',
      'is_active'
    );
  }

  if (isSelf && isDemotingFromAdmin) {
    throw new AccountServiceError(
      'CONFLICT',
      'Không thể tự đổi vai trò của tài khoản quản trị đang đăng nhập',
      'role'
    );
  }

  if (
    existing.role === 'admin' &&
    existing.is_active === true &&
    (isLocking || isDemotingFromAdmin)
  ) {
    const remainingAdmins = await countOtherActiveAdmins(admin, targetId);
    if (remainingAdmins === 0) {
      throw new AccountServiceError(
        'CONFLICT',
        isLocking
          ? 'Không thể khóa tài khoản quản trị viên đang hoạt động cuối cùng'
          : 'Không thể đổi vai trò của quản trị viên đang hoạt động cuối cùng',
        isLocking ? 'is_active' : 'role'
      );
    }
  }

  const authUpdatePayload: {
    ban_duration?: string;
    password?: string;
    user_metadata?: { full_name: string };
  } = {};

  const shouldUpdateBan =
    input.isActive !== undefined && input.isActive !== existing.is_active;
  const previousBanDuration = existing.is_active
    ? UNLOCK_BAN_DURATION
    : LOCK_BAN_DURATION;

  if (shouldUpdateBan) {
    authUpdatePayload.ban_duration = input.isActive
      ? UNLOCK_BAN_DURATION
      : LOCK_BAN_DURATION;
  }
  if (input.password !== undefined) {
    authUpdatePayload.password = input.password;
  }
  if (input.fullName !== undefined && input.fullName !== existing.full_name) {
    authUpdatePayload.user_metadata = { full_name: input.fullName };
  }

  let authUser: AuthUserSummary | null = null;
  let banUpdatedInAuth = false;

  if (Object.keys(authUpdatePayload).length > 0) {
    const { data: updatedAuth, error: updateAuthError } =
      await admin.auth.admin.updateUserById(targetId, authUpdatePayload);

    if (updateAuthError) {
      throw mapAccountError(updateAuthError);
    }

    banUpdatedInAuth = authUpdatePayload.ban_duration !== undefined;
    if (updatedAuth?.user) {
      authUser = {
        id: updatedAuth.user.id,
        email: updatedAuth.user.email,
        last_sign_in_at: updatedAuth.user.last_sign_in_at ?? null,
      };
    }
  }

  const profileUpdatePayload: {
    full_name?: string;
    role?: UserRole;
    is_active?: boolean;
  } = {};

  if (input.fullName !== undefined) {
    profileUpdatePayload.full_name = input.fullName;
  }
  if (input.role !== undefined) {
    profileUpdatePayload.role = input.role;
  }
  if (input.isActive !== undefined) {
    profileUpdatePayload.is_active = input.isActive;
  }

  let finalProfile = existing;

  if (Object.keys(profileUpdatePayload).length > 0) {
    const { data: updatedProfile, error: updateProfileError } = await admin
      .from('profiles')
      .update(profileUpdatePayload)
      .eq('id', targetId)
      .select(PROFILE_COLUMNS)
      .single();

    if (updateProfileError || !updatedProfile) {
      if (banUpdatedInAuth) {
        try {
          await admin.auth.admin.updateUserById(targetId, {
            ban_duration: previousBanDuration,
          });
        } catch {
          // Giữ nguyên lỗi chính khi hoàn tác trạng thái khóa trên Auth
        }
      }
      throw mapAccountError(
        updateProfileError ?? new Error('PROFILE_UPDATE_FAILED')
      );
    }

    finalProfile = updatedProfile as RawProfileRow;
  }

  if (!authUser) {
    const { data: fetchedAuth, error: fetchAuthError } =
      await admin.auth.admin.getUserById(targetId);
    if (fetchAuthError) {
      if (!isNotFoundAuthError(fetchAuthError)) {
        throw mapAccountError(fetchAuthError);
      }
    } else if (fetchedAuth?.user) {
      authUser = {
        id: fetchedAuth.user.id,
        email: fetchedAuth.user.email,
        last_sign_in_at: fetchedAuth.user.last_sign_in_at ?? null,
      };
    }
  }

  return normalizeAccountRecord(finalProfile, authUser);
}
