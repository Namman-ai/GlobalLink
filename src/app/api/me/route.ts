import { apiSuccess } from '@/lib/api/response';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';

export async function GET() {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.meRead);
  if (!auth.ok) {
    return auth.response;
  }

  const response = apiSuccess(auth.session, 200);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
