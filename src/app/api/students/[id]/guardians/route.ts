import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  GuardianServiceError,
  createGuardian,
  listGuardiansByStudent,
  parseGuardianActiveFilter,
  validateCreateGuardianPayload,
} from '@/services/guardians.service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.guardiansRead);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return mapErrorToResponse(
      'VALIDATION_ERROR',
      'Mã định danh học viên không hợp lệ',
      'id'
    );
  }

  const { searchParams } = new URL(request.url);
  const activeFilter = parseGuardianActiveFilter(
    searchParams.get('is_active') ?? searchParams.get('isActive')
  );
  if (!activeFilter.ok) {
    return mapErrorToResponse(
      'VALIDATION_ERROR',
      'Tham số lọc trạng thái không hợp lệ',
      'is_active'
    );
  }

  try {
    const result = await listGuardiansByStudent(
      auth.supabase,
      auth.session.role,
      id.trim(),
      { isActive: activeFilter.value }
    );
    return apiSuccess(result, 200);
  } catch (error) {
    if (error instanceof GuardianServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}

export async function POST(request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.guardiansWrite);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return mapErrorToResponse(
      'VALIDATION_ERROR',
      'Mã định danh học viên không hợp lệ',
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

  const validation = validateCreateGuardianPayload(body);
  if (!validation.ok) {
    return mapErrorToResponse(
      validation.code,
      validation.message,
      validation.field
    );
  }

  try {
    const guardian = await createGuardian(
      auth.supabase,
      id.trim(),
      validation.data
    );
    return apiSuccess(guardian, 201);
  } catch (error) {
    if (error instanceof GuardianServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}
