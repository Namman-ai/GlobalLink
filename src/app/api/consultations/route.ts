import { apiNotImplemented } from '@/lib/api/response';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';

export async function GET() {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.consultationsRead);
  if (!auth.ok) {
    return auth.response;
  }
  return apiNotImplemented('GET /api/consultations');
}

export async function POST() {
  return apiNotImplemented('POST /api/consultations');
}
