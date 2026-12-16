import { apiNotImplemented } from '@/lib/api/response';

export async function GET() {
  return apiNotImplemented('GET /api/admin/accounts');
}

export async function POST() {
  return apiNotImplemented('POST /api/admin/accounts');
}
