import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { parsePagination } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  StudentServiceError,
  createStudent,
  listStudents,
  parseAgeGroupFilter,
  validateCreateStudentPayload,
} from '@/services/students.service';

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.studentsRead);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const { page, pageSize, search } = parsePagination(searchParams);
    const ageGroupFilter = parseAgeGroupFilter(
      searchParams.get('age_group') ?? searchParams.get('ageGroup')
    );

    if (!ageGroupFilter.ok) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Tham số lọc nhóm tuổi không hợp lệ',
        'age_group'
      );
    }

    const result = await listStudents(auth.supabase, auth.session.role, {
      page,
      pageSize,
      search: search || undefined,
      ageGroup: ageGroupFilter.value,
    });

    return apiSuccess(result, 200);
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

export async function POST(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.studentsWrite);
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

  const validation = validateCreateStudentPayload(body);
  if (!validation.ok) {
    return mapErrorToResponse(
      validation.code,
      validation.message,
      validation.field
    );
  }

  try {
    const student = await createStudent(
      auth.supabase,
      validation.data,
      auth.session.id
    );
    return apiSuccess(student, 201);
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
