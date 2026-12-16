import { apiNotImplemented } from '@/lib/api/response';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  void _request;
  const { id } = await context.params;
  return apiNotImplemented(`GET /api/students/${id}`);
}

export async function PATCH(_request: Request, context: RouteContext) {
  void _request;
  const { id } = await context.params;
  return apiNotImplemented(`PATCH /api/students/${id}`);
}
