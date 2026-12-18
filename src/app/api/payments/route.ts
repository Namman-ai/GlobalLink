import { apiNotImplemented } from '@/lib/api/response';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';

export async function GET() {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.paymentsRead);
  if (!auth.ok) {
    return auth.response;
  }
  return apiNotImplemented('GET /api/payments');
}

export async function POST() {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.paymentsWrite);
  if (!auth.ok) {
    return auth.response;
  }
  return apiNotImplemented('POST /api/payments');
}
