import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  ClassServiceError,
  transitionClassStatus,
  validateTransitionClassStatusPayload,
} from '@/services/classes.service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.catalogWrite);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return mapErrorToResponse(
      'VALIDATION_ERROR',
      'Mã lớp học không hợp lệ',
      'id'
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return mapErrorToResponse(
      'VALIDATION_ERROR',
      'Nội dung yêu cầu không phải JSON hợp lệ'
    );
  }

  const validation = validateTransitionClassStatusPayload(body);
  if (!validation.ok) {
    return mapErrorToResponse(
      validation.code,
      validation.message,
      validation.field
    );
  }

  try {
    const updated = await transitionClassStatus(
      auth.supabase,
      id.trim(),
      validation.data
    );
    return apiSuccess(updated, 200);
  } catch (error) {
    if (error instanceof ClassServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}
