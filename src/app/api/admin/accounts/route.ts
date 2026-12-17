import { NextResponse } from 'next/server';
import { apiError, apiSuccess } from '@/lib/api/response';
import { parsePagination } from '@/lib/api/validators';
import { requireRole } from '@/lib/auth/session';
import type { UserRole } from '@/types/database';
import { AccountsServiceError, createAccount, listAccounts } from '@/services/accounts.service';

function authError(error: unknown) {
  if (error instanceof Error && error.message === 'UNAUTHORIZED') return apiError('UNAUTHORIZED', 'Vui lòng đăng nhập.', 401);
  if (error instanceof Error && error.message === 'FORBIDDEN') return apiError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.', 403);
  if (error instanceof AccountsServiceError) return apiError(error.status === 404 ? 'NOT_FOUND' : error.status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_ERROR', error.message, error.status);
  return apiError('INTERNAL_ERROR', 'Đã xảy ra lỗi khi xử lý tài khoản.', 500);
}

export async function GET(request: Request) {
  try {
    await requireRole(['admin'] as readonly UserRole[]);
    const params = parsePagination(new URL(request.url).searchParams);
    return apiSuccess(await listAccounts(params.page, params.pageSize, params.search));
  } catch (error) {
    return authError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRole(['admin'] as readonly UserRole[]);
    const body = await request.json();
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const role = body.role as UserRole;
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) return apiError('VALIDATION_ERROR', 'Email không hợp lệ.', 400, 'email');
    if (password.length < 8) return apiError('VALIDATION_ERROR', 'Mật khẩu phải có ít nhất 8 ký tự.', 400, 'password');
    if (!fullName || fullName.length > 150) return apiError('VALIDATION_ERROR', 'Họ và tên không hợp lệ.', 400, 'fullName');
    if (!['admin', 'academic', 'advisor', 'cashier'].includes(role)) return apiError('VALIDATION_ERROR', 'Vai trò không hợp lệ.', 400, 'role');
    return apiSuccess(await createAccount({ email, password, fullName, role }), 201);
  } catch (error) {
    return authError(error);
  }
}
