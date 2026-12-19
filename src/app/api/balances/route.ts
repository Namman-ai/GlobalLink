import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid, parsePagination } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  BalanceServiceError,
  listBalances,
  parseBalanceSort,
  parseBalanceStatusFilter,
  parseBalanceViewMode,
} from '@/services/balances.service';

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.balancesRead);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const { page, pageSize, search } = parsePagination(searchParams);

    const parsedView = parseBalanceViewMode(searchParams.get('view'));
    if (parsedView === null) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Chế độ hiển thị không hợp lệ (students hoặc enrollments)',
        'view'
      );
    }

    const parsedStatus = parseBalanceStatusFilter(searchParams.get('status'));
    if (parsedStatus === null) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Trạng thái công nợ không hợp lệ',
        'status'
      );
    }

    const parsedSort = parseBalanceSort(searchParams.get('sort'));
    if (parsedSort === null) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Tùy chọn sắp xếp không hợp lệ',
        'sort'
      );
    }

    const rawStudentId =
      searchParams.get('student_id') ?? searchParams.get('studentId');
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

    const rawClassId =
      searchParams.get('class_id') ?? searchParams.get('classId');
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

    const result = await listBalances(auth.supabase, {
      page,
      pageSize,
      view: parsedView,
      search: search || undefined,
      studentId: rawStudentId?.trim() || undefined,
      classId: rawClassId?.trim() || undefined,
      status: parsedStatus,
      sort: parsedSort,
    });

    return apiSuccess(result, 200);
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
