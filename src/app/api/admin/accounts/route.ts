import { mapErrorToResponse } from '@/lib/api/errors';
import { apiSuccess } from '@/lib/api/response';
import { parsePagination } from '@/lib/api/validators';
import { API_ROLE_MATRIX } from '@/lib/auth/permissions';
import { authorizeApiRequest } from '@/lib/auth/session';
import {
  AccountServiceError,
  createAccount,
  listAccounts,
  parseAccountActiveFilter,
  parseRoleFilter,
  validateCreateAccountPayload,
} from '@/services/accounts.service';

function withNoStore(response: Response) {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function GET(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.accountsManage);
  if (!auth.ok) {
    return withNoStore(auth.response);
  }

  try {
    const { searchParams } = new URL(request.url);
    const { page, pageSize, search } = parsePagination(searchParams);
    const roleFilter = parseRoleFilter(searchParams.get('role'));

    if (!roleFilter.ok) {
      return withNoStore(
        mapErrorToResponse(
          'VALIDATION_ERROR',
          'Tham số lọc vai trò không hợp lệ',
          'role'
        )
      );
    }

    const activeFilter = parseAccountActiveFilter(
      searchParams.get('is_active') ?? searchParams.get('isActive')
    );

    if (!activeFilter.ok) {
      return withNoStore(
        mapErrorToResponse(
          'VALIDATION_ERROR',
          'Tham số lọc trạng thái không hợp lệ',
          'is_active'
        )
      );
    }

    const result = await listAccounts(auth.session, {
      page,
      pageSize,
      search: search || undefined,
      role: roleFilter.value,
      isActive: activeFilter.value,
    });

    return withNoStore(apiSuccess(result, 200));
  } catch (error) {
    if (error instanceof AccountServiceError) {
      return withNoStore(
        mapErrorToResponse(error.code, error.overrideMessage, error.field)
      );
    }
    return withNoStore(mapErrorToResponse('INTERNAL_ERROR'));
  }
}

export async function POST(request: Request) {
  const auth = await authorizeApiRequest(API_ROLE_MATRIX.accountsManage);
  if (!auth.ok) {
    return withNoStore(auth.response);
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

  const validation = validateCreateAccountPayload(body);
  if (!validation.ok) {
    return withNoStore(
      mapErrorToResponse(validation.code, validation.message, validation.field)
    );
  }

  try {
    const account = await createAccount(auth.session, validation.data);
    return withNoStore(apiSuccess(account, 201));
  } catch (error) {
    if (error instanceof AccountServiceError) {
      return withNoStore(
        mapErrorToResponse(error.code, error.overrideMessage, error.field)
      );
    }
    return withNoStore(mapErrorToResponse('INTERNAL_ERROR'));
  }
}
