import { apiError, apiSuccess } from '@/lib/api/response';
import { isValidUuid } from '@/lib/api/validators';
import { requireRole } from '@/lib/auth/session';
import type { UserRole } from '@/types/database';
import { AccountsServiceError, setAccountActive } from '@/services/accounts.service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireRole(['admin'] as readonly UserRole[]);
    const { id } = await context.params;
    if (!isValidUuid(id)) return apiError('VALIDATION_ERROR', 'Mã tài khoản không hợp lệ.', 400, 'id');
    const body = await request.json();
    if (typeof body.isActive !== 'boolean') return apiError('VALIDATION_ERROR', 'isActive phải là true hoặc false.', 400, 'isActive');
    return apiSuccess(await setAccountActive(id, body.isActive));
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHORIZED') return apiError('UNAUTHORIZED', 'Vui lòng đăng nhập.', 401);
    if (error instanceof Error && error.message === 'FORBIDDEN') return apiError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.', 403);
    if (error instanceof AccountsServiceError) return apiError(error.status === 404 ? 'NOT_FOUND' : error.status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_ERROR', error.message, error.status);
    return apiError('INTERNAL_ERROR', 'Đã xảy ra lỗi khi cập nhật tài khoản.', 500);
  }
}
