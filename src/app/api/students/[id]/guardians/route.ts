import { apiNotImplemented } from '@/lib/api/response';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, context: RouteContext) {
  void _request;
  const { id } = await context.params;
  return apiNotImplemented(`POST /api/students/${id}/guardians`);
}
