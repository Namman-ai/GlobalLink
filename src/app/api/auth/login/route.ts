import type { NextResponse } from 'next/server';
import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { createClient } from '@/lib/supabase/server';
import {
  AuthServiceError,
  signInWithEmailPassword,
  validateLoginPayload,
} from '@/services/auth.service';

function withNoStore(response: NextResponse): NextResponse {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return withNoStore(
      mapErrorToResponse(
        'VALIDATION_ERROR',
        'Nội dung yêu cầu không phải JSON hợp lệ'
      )
    );
  }

  const validation = validateLoginPayload(body);
  if (!validation.ok) {
    return withNoStore(
      mapErrorToResponse(validation.code, validation.message, validation.field)
    );
  }

  try {
    const supabase = await createClient();
    const result = await signInWithEmailPassword(supabase, validation.data);
    return withNoStore(apiSuccess(result, 200));
  } catch (error) {
    if (error instanceof AuthServiceError) {
      return withNoStore(
        mapErrorToResponse(error.code, error.overrideMessage, error.field)
      );
    }
    return withNoStore(mapErrorToResponse('INTERNAL_ERROR'));
  }
}
