import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  StudentServiceError,
  getStudentById,
  updateStudent,
  validateUpdateStudentPayload,
} from '@/services/students.service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.studentsRead);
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

  try {
    const student = await getStudentById(
      auth.supabase,
      auth.session.role,
      id.trim()
    );
    return apiSuccess(student, 200);
  } catch (error) {
    if (error instanceof StudentServiceError) {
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
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.studentsWrite);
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

  const validation = validateUpdateStudentPayload(body);
  if (!validation.ok) {
    return mapErrorToResponse(
      validation.code,
      validation.message,
      validation.field
    );
  }

  try {
    const student = await updateStudent(
      auth.supabase,
      id.trim(),
      validation.data
    );
    return apiSuccess(student, 200);
  } catch (error) {
    if (error instanceof StudentServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}
