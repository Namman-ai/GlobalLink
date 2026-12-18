import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid, parsePagination } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  ClassServiceError,
  createClass,
  listClasses,
  parseClassStatusFilter,
  validateCreateClassPayload,
} from '@/services/classes.service';

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.catalogRead);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const { page, pageSize, search } = parsePagination(searchParams);

    const rawCourseId =
      searchParams.get('course_id') ?? searchParams.get('courseId');
    let courseId: string | undefined;
    if (rawCourseId !== null && rawCourseId.trim() !== '') {
      if (!isValidUuid(rawCourseId)) {
        return mapErrorToResponse(
          'VALIDATION_ERROR',
          'Mã khóa học lọc không hợp lệ',
          'course_id'
        );
      }
      courseId = rawCourseId.trim();
    }

    const rawTeacherId =
      searchParams.get('teacher_id') ?? searchParams.get('teacherId');
    let teacherId: string | undefined;
    if (rawTeacherId !== null && rawTeacherId.trim() !== '') {
      const normalizedTeacher = rawTeacherId.trim();
      if (normalizedTeacher === 'unassigned') {
        teacherId = 'unassigned';
      } else if (isValidUuid(normalizedTeacher)) {
        teacherId = normalizedTeacher;
      } else {
        return mapErrorToResponse(
          'VALIDATION_ERROR',
          'Mã giáo viên lọc không hợp lệ',
          'teacher_id'
        );
      }
    }

    const statusFilter = parseClassStatusFilter(searchParams.get('status'));
    if (!statusFilter.ok) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Tham số lọc trạng thái lớp không hợp lệ',
        'status'
      );
    }

    const result = await listClasses(auth.supabase, {
      page,
      pageSize,
      search: search || undefined,
      courseId,
      teacherId,
      status: statusFilter.value,
    });

    return apiSuccess(result, 200);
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

  const validation = validateCreateClassPayload(body);
  if (!validation.ok) {
    return mapErrorToResponse(
      validation.code,
      validation.message,
      validation.field
    );
  }

  try {
    const created = await createClass(
      auth.supabase,
      validation.data,
      auth.session.id
    );
    return apiSuccess(created, 201);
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
