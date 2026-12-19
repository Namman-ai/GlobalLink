import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  ConsultationServiceError,
  getConsultationById,
  updateConsultation,
  validateUpdateConsultationPayload,
} from '@/services/consultations.service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function withNoStore(response: Response) {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.consultationsRead);
  if (!auth.ok) {
    return withNoStore(auth.response);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return withNoStore(
      mapErrorToResponse(
        'VALIDATION_ERROR',
        'Mã yêu cầu tư vấn không hợp lệ',
        'id'
      )
    );
  }

  try {
    const consultation = await getConsultationById(
      auth.supabase,
      auth.session,
      id.trim()
    );
    return withNoStore(apiSuccess(consultation, 200));
  } catch (error) {
    if (error instanceof ConsultationServiceError) {
      return withNoStore(
        mapErrorToResponse(error.code, error.overrideMessage, error.field)
      );
    }
    return withNoStore(mapErrorToResponse('INTERNAL_ERROR'));
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.consultationsWrite);
  if (!auth.ok) {
    return withNoStore(auth.response);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return withNoStore(
      mapErrorToResponse(
        'VALIDATION_ERROR',
        'Mã yêu cầu tư vấn không hợp lệ',
        'id'
      )
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return withNoStore(
      mapErrorToResponse(
        'VALIDATION_ERROR',
        'Nội dung yêu cầu không phải JSON hợp lệ'
      )
    );
  }

  const validation = validateUpdateConsultationPayload(body);
  if (!validation.ok) {
    return withNoStore(
      mapErrorToResponse(validation.code, validation.message, validation.field)
    );
  }

  try {
    const updated = await updateConsultation(
      auth.supabase,
      auth.session,
      id.trim(),
      validation.data
    );
    return withNoStore(apiSuccess(updated, 200));
  } catch (error) {
    if (error instanceof ConsultationServiceError) {
      return withNoStore(
        mapErrorToResponse(error.code, error.overrideMessage, error.field)
      );
    }
    return withNoStore(mapErrorToResponse('INTERNAL_ERROR'));
  }
}
