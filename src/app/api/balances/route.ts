import { apiNotImplemented } from '@/lib/api/response';

export async function GET() {
  return apiNotImplemented('GET /api/balances');
}
