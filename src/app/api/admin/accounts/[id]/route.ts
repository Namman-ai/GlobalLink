import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { isValidUuid } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  AccountServiceError,
  getAccountById,
  updateAccount,
  validateUpdateAccountPayload,
} from '@/services/accounts.service';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function withNoStore(response: Response) {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.accountsManage);
  if (!auth.ok) {
    return withNoStore(auth.response);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return withNoStore(
      mapErrorToResponse(
        'VALIDATION_ERROR',
        'Mã tài khoản không hợp lệ',
        'id'
      )
    );
  }

  try {
    const account = await getAccountById(auth.session, id.trim());
    return withNoStore(apiSuccess(account, 200));
  } catch (error) {
    if (error instanceof AccountServiceError) {
      return withNoStore(
        mapErrorToResponse(error.code, error.overrideMessage, error.field)
      );
    }
    return withNoStore(mapErrorToResponse('INTERNAL_ERROR'));
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.accountsManage);
  if (!auth.ok) {
    return withNoStore(auth.response);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return withNoStore(
      mapErrorToResponse(
        'VALIDATION_ERROR',
        'Mã tài khoản không hợp lệ',
        'id'
      )
    );
  }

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

  const validation = validateUpdateAccountPayload(body);
  if (!validation.ok) {
    return withNoStore(
      mapErrorToResponse(validation.code, validation.message, validation.field)
    );
  }

  try {
    const account = await updateAccount(
      auth.session,
      id.trim(),
      validation.data
    );
    return withNoStore(apiSuccess(account, 200));
  } catch (error) {
    if (error instanceof AccountServiceError) {
      return withNoStore(
        mapErrorToResponse(error.code, error.overrideMessage, error.field)
      );
    }
    return withNoStore(mapErrorToResponse('INTERNAL_ERROR'));
  }
}
