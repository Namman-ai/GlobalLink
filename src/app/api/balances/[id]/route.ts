import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  BalanceServiceError,
  getEnrollmentBalanceById,
} from '@/services/balances.service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.balancesRead);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return mapErrorToResponse(
      'VALIDATION_ERROR',
      'Mã lượt đăng ký không hợp lệ',
      'id'
    );
  }

  try {
    const detail = await getEnrollmentBalanceById(auth.supabase, id.trim());
    return apiSuccess(detail, 200);
  } catch (error) {
    if (error instanceof BalanceServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}
