import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { parsePagination } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  TeacherServiceError,
  createTeacher,
  listTeachers,
  parseActiveFilter,
  validateCreateTeacherPayload,
} from '@/services/teachers.service';

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.catalogRead);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const { page, pageSize, search } = parsePagination(searchParams);
    const activeFilter = parseActiveFilter(
      searchParams.get('is_active') ?? searchParams.get('isActive')
    );

    if (!activeFilter.ok) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Tham số lọc trạng thái không hợp lệ',
        'is_active'
      );
    }

    const result = await listTeachers(auth.supabase, {
      page,
      pageSize,
      search: search || undefined,
      isActive: activeFilter.value,
    });

    return apiSuccess(result, 200);
  } catch (error) {
    if (error instanceof TeacherServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}

export async function POST(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.catalogWrite);
  if (!auth.ok) {
    return auth.response;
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

  const validation = validateCreateTeacherPayload(body);
  if (!validation.ok) {
    return mapErrorToResponse(
      validation.code,
      validation.message,
      validation.field
    );
  }

  try {
    const teacher = await createTeacher(auth.supabase, validation.data);
    return apiSuccess(teacher, 201);
  } catch (error) {
    if (error instanceof TeacherServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}
