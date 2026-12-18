import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid, parsePagination } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  createEnrollmentWithChecks,
  EnrollmentServiceError,
  listEnrollmentsWithDetails,
  validateCreateEnrollmentPayload,
} from '@/services/enrollments.service';

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.enrollmentsRead);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const { page, pageSize, search } = parsePagination(searchParams);

    const rawStudentId =
      searchParams.get('student_id') ?? searchParams.get('studentId');
    const rawClassId =
      searchParams.get('class_id') ?? searchParams.get('classId');

    if (
      rawStudentId !== null &&
      rawStudentId.trim() !== '' &&
      !isValidUuid(rawStudentId)
    ) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Tham số lọc học viên không hợp lệ',
        'student_id'
      );
    }

    if (
      rawClassId !== null &&
      rawClassId.trim() !== '' &&
      !isValidUuid(rawClassId)
    ) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Tham số lọc lớp học không hợp lệ',
        'class_id'
      );
    }

    const result = await listEnrollmentsWithDetails(auth.supabase, {
      page,
      pageSize,
      search: search || undefined,
      studentId: rawStudentId?.trim() || undefined,
      classId: rawClassId?.trim() || undefined,
    });

    return apiSuccess(result, 200);
  } catch (error) {
    if (error instanceof EnrollmentServiceError) {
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
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.enrollmentsWrite);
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

  const validation = validateCreateEnrollmentPayload(body);
  if (!validation.ok) {
    return mapErrorToResponse(
      validation.code,
      validation.message,
      validation.field
    );
  }

  try {
    const enrollment = await createEnrollmentWithChecks(
      auth.supabase,
      validation.data
    );
    return apiSuccess(enrollment, 201);
  } catch (error) {
    if (error instanceof EnrollmentServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}
