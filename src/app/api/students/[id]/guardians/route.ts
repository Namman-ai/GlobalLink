import { apiNotImplemented } from '@/lib/api/response';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  void _request;
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.guardiansRead);
  if (!auth.ok) {
    return auth.response;
  }
  const { id } = await context.params;
  return apiNotImplemented(`GET /api/students/${id}/guardians`);
}

export async function POST(_request: Request, context: RouteContext) {
  void _request;
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.guardiansWrite);
  if (!auth.ok) {
    return auth.response;
  }
  const { id } = await context.params;
  return apiNotImplemented(`POST /api/students/${id}/guardians`);
}
