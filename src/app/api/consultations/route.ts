import { mapErrorToResponse } from '@/lib/api/errors';
import { apiNotImplemented, apiSuccess } from '@/lib/api/response';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import { createPublicClient } from '@/lib/supabase/public';
import {
  ConsultationServiceError,
  checkConsultationRateLimit,
  createPublicConsultation,
  extractClientIp,
  validateCreateConsultationPayload,
} from '@/services/consultations.service';

export async function GET() {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.consultationsRead);
  if (!auth.ok) {
    return auth.response;
  }
  return apiNotImplemented('GET /api/consultations');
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
