import { apiNotImplemented } from '@/lib/api/response';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';

export async function GET() {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.accountsManage);
  if (!auth.ok) {
    return auth.response;
  }
  return apiNotImplemented('GET /api/admin/accounts');
}

export async function POST() {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.accountsManage);
  if (!auth.ok) {
    return auth.response;
  }
  return apiNotImplemented('POST /api/admin/accounts');
}
