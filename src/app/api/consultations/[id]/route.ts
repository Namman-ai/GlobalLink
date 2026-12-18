import { apiNotImplemented } from '@/lib/api/response';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  void _request;
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.consultationsRead);
  if (!auth.ok) {
    return auth.response;
  }
  const { id } = await context.params;
  return apiNotImplemented(`GET /api/consultations/${id}`);
}

export async function PATCH(_request: Request, context: RouteContext) {
  void _request;
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.consultationsWrite);
  if (!auth.ok) {
    return auth.response;
  }
  const { id } = await context.params;
  return apiNotImplemented(`PATCH /api/consultations/${id}`);
}
