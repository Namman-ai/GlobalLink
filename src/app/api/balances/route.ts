import { apiNotImplemented } from '@/lib/api/response';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';

export async function GET() {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.balancesRead);
  if (!auth.ok) {
    return auth.response;
  }
  return apiNotImplemented('GET /api/balances');
}
