import type { NextResponse } from 'next/server';
import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { createClient } from '@/lib/supabase/server';
import {
  AuthServiceError,
  signOutCurrentSession,
} from '@/services/auth.service';

function withNoStore(response: NextResponse): NextResponse {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function POST() {
  try {
    const supabase = await createClient();
    const result = await signOutCurrentSession(supabase);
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
