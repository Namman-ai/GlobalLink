import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { parsePagination } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import { createPublicClient } from '@/lib/supabase/public';
import {
  ConsultationServiceError,
  checkConsultationRateLimit,
  createPublicConsultation,
  extractClientIp,
  listConsultations,
  parseConsultStatusFilter,
  validateCreateConsultationPayload,
} from '@/services/consultations.service';

function withNoStore(response: Response) {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.consultationsRead);
  if (!auth.ok) {
    return withNoStore(auth.response);
  }

  try {
    const { searchParams } = new URL(request.url);
    const { page, pageSize, search } = parsePagination(searchParams);
    const statusFilter = parseConsultStatusFilter(searchParams.get('status'));

    if (!statusFilter.ok) {
      return withNoStore(
        mapErrorToResponse(
          'VALIDATION_ERROR',
          'Tham số lọc trạng thái không hợp lệ',
          'status'
        )
      );
    }

    const result = await listConsultations(auth.supabase, auth.session, {
      page,
      pageSize,
      search: search || undefined,
      status: statusFilter.value,
    });

    return withNoStore(apiSuccess(result, 200));
  } catch (error) {
    if (error instanceof ConsultationServiceError) {
      return withNoStore(
        mapErrorToResponse(error.code, error.overrideMessage, error.field)
      );
    }
    return withNoStore(mapErrorToResponse('INTERNAL_ERROR'));
  }
}

export async function POST(request: Request) {
  const clientIp = extractClientIp(request.headers);
  const rateLimit = checkConsultationRateLimit(clientIp);
  if (!rateLimit.allowed) {
    const response = mapErrorToResponse('RATE_LIMITED');
    response.headers.set('Retry-After', String(rateLimit.retryAfterSeconds));
    return response;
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

  const validation = validateCreateConsultationPayload(body);
  if (!validation.ok) {
    return mapErrorToResponse(
      validation.code,
      validation.message,
      validation.field
    );
  }

  if (validation.data.honeypotTriggered) {
    return apiSuccess(
      {
        accepted: true as const,
        status: 'new' as const,
        submitted_at: new Date().toISOString(),
      },
      201
    );
  }

  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return mapErrorToResponse('INTERNAL_ERROR');
  }

  try {
    const supabase = createPublicClient();
    const result = await createPublicConsultation(supabase, validation.data);
    return apiSuccess(result, 201);
  } catch (error) {
    if (error instanceof ConsultationServiceError) {
      return mapErrorToResponse(
        error.code,
        error.overrideMessage,
        error.field
      );
    }
    return mapErrorToResponse('INTERNAL_ERROR');
  }
}
