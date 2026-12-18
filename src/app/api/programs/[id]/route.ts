import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  CatalogServiceError,
  getProgramById,
  updateProgram,
  validateUpdateProgramPayload,
} from '@/services/catalog.service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.catalogRead);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return mapErrorToResponse(
      'VALIDATION_ERROR',
      'Mã chương trình không hợp lệ',
      'id'
    );
  }

  try {
    const program = await getProgramById(auth.supabase, id.trim());
    return apiSuccess(program, 200);
  } catch (error) {
    if (error instanceof CatalogServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.catalogWrite);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return mapErrorToResponse(
      'VALIDATION_ERROR',
      'Mã chương trình không hợp lệ',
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

  const validation = validateUpdateProgramPayload(body);
  if (!validation.ok) {
    return mapErrorToResponse(
      validation.code,
      validation.message,
      validation.field
    );
  }

  try {
    const program = await updateProgram(
      auth.supabase,
      id.trim(),
      validation.data
    );
    return apiSuccess(program, 200);
  } catch (error) {
    if (error instanceof CatalogServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}
