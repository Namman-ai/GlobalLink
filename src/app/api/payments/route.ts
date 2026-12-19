import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid, parsePagination } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  createPaymentWithChecks,
  listPaymentsWithDetails,
  parsePaymentDateFilter,
  parsePaymentMethodFilter,
  PaymentServiceError,
  validateCreatePaymentPayload,
} from '@/services/payments.service';

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.paymentsRead);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const { page, pageSize, search } = parsePagination(searchParams);

    const rawEnrollmentId =
      searchParams.get('enrollment_id') ?? searchParams.get('enrollmentId');
    const rawStudentId =
      searchParams.get('student_id') ?? searchParams.get('studentId');
    const rawMethod = searchParams.get('method');
    const rawDate = searchParams.get('date');

    if (
      rawEnrollmentId !== null &&
      rawEnrollmentId.trim() !== '' &&
      !isValidUuid(rawEnrollmentId)
    ) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Tham số lọc lượt đăng ký không hợp lệ',
        'enrollment_id'
      );
    }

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

    const parsedMethod = parsePaymentMethodFilter(rawMethod);
    if (parsedMethod === null) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Tham số phương thức thanh toán không hợp lệ',
        'method'
      );
    }

    const parsedDate = parsePaymentDateFilter(rawDate);
    if (parsedDate === null) {
      return mapErrorToResponse(
        'VALIDATION_ERROR',
        'Tham số ngày lọc không hợp lệ (định dạng YYYY-MM-DD)',
        'date'
      );
    }

    const result = await listPaymentsWithDetails(auth.supabase, {
      page,
      pageSize,
      search: search || undefined,
      enrollmentId: rawEnrollmentId?.trim() || undefined,
      studentId: rawStudentId?.trim() || undefined,
      method: parsedMethod === 'all' ? undefined : parsedMethod,
      date: parsedDate === 'all' ? undefined : parsedDate.date,
    });

    return apiSuccess(result, 200);
  } catch (error) {
    if (error instanceof PaymentServiceError) {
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
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.paymentsWrite);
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

  const validation = validateCreatePaymentPayload(body);
  if (!validation.ok) {
    return mapErrorToResponse(
      validation.code,
      validation.message,
      validation.field
    );
  }

  try {
    const payment = await createPaymentWithChecks(
      auth.supabase,
      validation.data
    );
    return apiSuccess(payment, 201);
  } catch (error) {
    if (error instanceof PaymentServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}
