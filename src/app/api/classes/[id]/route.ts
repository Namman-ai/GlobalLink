import { apiNotImplemented } from '@/lib/api/response';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  void _request;
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.catalogRead);
  if (!auth.ok) {
    return auth.response;
  }
  const { id } = await context.params;
  return apiNotImplemented(`GET /api/classes/${id}`);
}

export async function PATCH(_request: Request, context: RouteContext) {
  void _request;
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.catalogWrite);
  if (!auth.ok) {
    return auth.response;
  }
  const { id } = await context.params;
  return apiNotImplemented(`PATCH /api/classes/${id}`);
}
