import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  ChatSessionError,
  purgeExpiredChatSessions,
} from '@/app/api/chat/_chatbot/session';

export interface ChatCleanupDeps {
  cronSecret?: string;
  purgeExpiredSessions?: () => Promise<number>;
  now?: () => Date;
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
};

function jsonResponse(body: object, status: number) {
  return NextResponse.json(body, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

function isAuthorizedBearerToken(
  authorizationHeader: string | null,
  expectedSecret: string
): boolean {
  if (!authorizationHeader) {
    return false;
  }

  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    return false;
  }

  const providedBytes = Buffer.from(match[1].trim(), 'utf8');
  const expectedBytes = Buffer.from(expectedSecret, 'utf8');

  if (providedBytes.length !== expectedBytes.length) {
    return false;
  }

  return timingSafeEqual(providedBytes, expectedBytes);
}

/**
 * Xử lý tác vụ định kỳ xóa các phiên trò chuyện quá hạn 30 ngày (`GL-49`, `BR18`, `CB03`).
 * Bảo vệ bằng Bearer token `CRON_SECRET` và chỉ gọi qua `session.ts`.
 */
export async function handleChatCleanupRequest(
  request: Request,
  deps: ChatCleanupDeps = {}
) {
  const configuredSecret =
    deps.cronSecret !== undefined
      ? deps.cronSecret.trim()
      : (process.env.CRON_SECRET?.trim() ?? '');

  if (!configuredSecret) {
    return jsonResponse(
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Tác vụ dọn phiên chưa được cấu hình trên máy chủ.',
        },
      },
      503
    );
  }

  const authHeader = request.headers.get('authorization');
  if (!isAuthorizedBearerToken(authHeader, configuredSecret)) {
    return jsonResponse(
      {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Không có quyền thực thi tác vụ định kỳ.',
        },
      },
      401
    );
  }

  const purge =
    deps.purgeExpiredSessions ?? (() => purgeExpiredChatSessions());
  const now = deps.now ? deps.now() : new Date();

  try {
    const deletedSessions = await purge();
    return jsonResponse(
      {
        data: {
          deletedSessions,
          purgedAt: now.toISOString(),
        },
      },
      200
    );
  } catch (error) {
    const name = error instanceof Error ? error.name : 'UnknownError';
    const code =
      error instanceof ChatSessionError ? error.code : 'UNKNOWN_ERROR';
    console.error('Lỗi thực thi cron dọn phiên chatbot (GL-49):', {
      name,
      code,
    });
    return jsonResponse(
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Không thể hoàn tất tác vụ dọn phiên trò chuyện.',
        },
      },
      500
    );
  }
}
