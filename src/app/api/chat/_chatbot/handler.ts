import { NextResponse } from 'next/server';
import {
  CHATBOT_FALLBACK_MESSAGE,
  CONSULTATION_PATH,
  getGeminiModel,
} from '@/app/api/chat/_chatbot/config';
import {
  ChatbotContextError,
  loadPublicContext,
  type ChatIntent,
  type PublicChatContext,
} from '@/app/api/chat/_chatbot/context';
import {
  buildPrompt,
  callGemini,
  type GeminiRawResponse,
} from '@/app/api/chat/_chatbot/gemini';
import {
  ChatSessionError,
  createChatSessionStore,
  isChatSessionPersistenceConfigured,
  type ChatSessionStore,
  type SaveTurnParams,
} from '@/app/api/chat/_chatbot/session';
import {
  parseChatRequestBody,
  type ChatHistoryEntry,
} from '@/app/api/chat/_chatbot/validate';
import { verifyAnswer } from '@/app/api/chat/_chatbot/verify';
import type { ChatOutcome } from '@/types/database';

export interface ChatApiSuccessPayload {
  reply: string;
  outcome: ChatOutcome;
  suggestConsultation: boolean;
  consultationUrl: string;
  intent: ChatIntent;
  sessionId: string | null;
  mode: 'gemini' | 'fallback' | 'mock';
  model: string;
  latencyMs: number;
}

export interface ChatHandlerDeps {
  loadContext?: (message: string) => Promise<PublicChatContext>;
  invokeGemini?: (prompt: string) => Promise<GeminiRawResponse | null>;
  sessionStore?: ChatSessionStore | null;
  apiKey?: string;
  model?: string;
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
};

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

function logSafeSessionFailure(context: string, error: unknown): void {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const code =
    error instanceof ChatSessionError ? error.code : 'UNKNOWN_ERROR';
  console.error(context, { name, code });
}

async function persistTurnSafely(
  sessionStore: ChatSessionStore | null,
  sessionPersisted: boolean,
  params: SaveTurnParams
): Promise<void> {
  if (!sessionStore || !sessionPersisted) {
    return;
  }
  try {
    await sessionStore.saveTurn(params);
  } catch (error) {
    logSafeSessionFailure('Lỗi lưu lượt hội thoại chatbot (GL-49):', error);
  }
}

export async function handleChatPost(
  request: Request,
  deps: ChatHandlerDeps = {}
) {
  const startedAt = performance.now();

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse(
      {
        error: 'Dữ liệu gửi lên không đúng định dạng JSON.',
        code: 'VALIDATION_ERROR',
      },
      400
    );
  }

  const parsedRequest = await parseChatRequestBody(rawBody);
  if (!parsedRequest.ok) {
    return jsonResponse(
      {
        error: parsedRequest.message,
        code: parsedRequest.errorCode,
      },
      400
    );
  }

  const { message, sessionId: requestedSessionId, recentHistory } =
    parsedRequest.data;

  const sessionStore: ChatSessionStore | null =
    deps.sessionStore === null
      ? null
      : (deps.sessionStore ??
        (isChatSessionPersistenceConfigured()
          ? createChatSessionStore()
          : null));

  let activeSessionId: string | null = requestedSessionId;
  let sessionPersisted = false;
  let effectiveRecentHistory: ChatHistoryEntry[] = recentHistory;

  if (sessionStore) {
    try {
      const resolved =
        await sessionStore.resolveOrCreateSession(requestedSessionId);
      activeSessionId = resolved.sessionId;
      sessionPersisted = true;

      if (resolved.rotated) {
        effectiveRecentHistory = [];
      } else if (!resolved.created) {
        try {
          effectiveRecentHistory = await sessionStore.getRecentHistory(
            activeSessionId,
            { skipExpiryCheck: true }
          );
        } catch (historyError) {
          logSafeSessionFailure(
            'Lỗi đọc lịch sử phiên chatbot (GL-49):',
            historyError
          );
          effectiveRecentHistory = [];
        }
      }

      if (sessionStore.maybePurgeExpiredSessions) {
        try {
          await sessionStore.maybePurgeExpiredSessions();
        } catch (purgeError) {
          logSafeSessionFailure(
            'Lỗi dọn phiên chat hết hạn cơ hội (GL-49):',
            purgeError
          );
        }
      }
    } catch (sessionError) {
      logSafeSessionFailure(
        'Lỗi xác thực/tạo phiên chatbot (GL-49):',
        sessionError
      );
      activeSessionId = requestedSessionId;
      sessionPersisted = false;
      effectiveRecentHistory = recentHistory;
    }
  }

  const model = deps.model?.trim() || getGeminiModel();
  const apiKey =
    deps.apiKey !== undefined
      ? deps.apiKey.trim()
      : (process.env.GEMINI_API_KEY?.trim() ?? '');

  let context: PublicChatContext;
  try {
    context = deps.loadContext
      ? await deps.loadContext(message)
      : await loadPublicContext(message);
  } catch (error) {
    const code =
      error instanceof ChatbotContextError ? error.code : 'UNKNOWN_ERROR';
    console.error('Lỗi tải dữ liệu công khai cho chatbot (GL-45):', {
      name: error instanceof Error ? error.name : 'UnknownError',
      code,
    });

    if (activeSessionId) {
      await persistTurnSafely(sessionStore, sessionPersisted, {
        sessionId: activeSessionId,
        userContent: message,
        botContent: CHATBOT_FALLBACK_MESSAGE,
        outcome: 'fallback_error',
      });
    }

    const fallbackPayload: ChatApiSuccessPayload = {
      reply: CHATBOT_FALLBACK_MESSAGE,
      outcome: 'fallback_error',
      suggestConsultation: true,
      consultationUrl: CONSULTATION_PATH,
      intent: 'general',
      sessionId: activeSessionId,
      mode: 'fallback',
      model,
      latencyMs: Math.round(performance.now() - startedAt),
    };
    return jsonResponse(fallbackPayload, 200);
  }

  if (!deps.invokeGemini && !apiKey) {
    const mockReply =
      'Cảm ơn bạn đã liên hệ Trung tâm Anh ngữ Global Link! Hiện trợ lý AI đang ở chế độ khung mẫu (chưa cấu hình khóa dịch vụ AI trên máy chủ). Bạn có thể gửi yêu cầu tư vấn tại /tu-van để nhân viên hỗ trợ chi tiết.';

    if (activeSessionId) {
      await persistTurnSafely(sessionStore, sessionPersisted, {
        sessionId: activeSessionId,
        userContent: message,
        botContent: mockReply,
        outcome: 'fallback_error',
      });
    }

    const mockPayload: ChatApiSuccessPayload = {
      reply: mockReply,
      outcome: 'fallback_error',
      suggestConsultation: true,
      consultationUrl: CONSULTATION_PATH,
      intent: context.intent,
      sessionId: activeSessionId,
      mode: 'mock',
      model,
      latencyMs: Math.round(performance.now() - startedAt),
    };
    return jsonResponse(mockPayload, 200);
  }

  const prompt = buildPrompt(message, context, effectiveRecentHistory);
  const geminiStartedAt = performance.now();
  const rawResponse = deps.invokeGemini
    ? await deps.invokeGemini(prompt)
    : await callGemini(prompt, { apiKey, model });

  const verified = verifyAnswer(rawResponse, context);
  if (verified.downgraded) {
    console.warn('Chatbot verifyAnswer hạ cấp/điều chỉnh phản hồi (GL-47):', {
      intent: context.intent,
      outcome: verified.outcome,
      issues: verified.issues ?? [],
    });
  }
  const latencyMs = Math.round(performance.now() - geminiStartedAt);

  if (activeSessionId) {
    await persistTurnSafely(sessionStore, sessionPersisted, {
      sessionId: activeSessionId,
      userContent: message,
      botContent: verified.answer,
      outcome: verified.outcome,
    });
  }

  const payload: ChatApiSuccessPayload = {
    reply: verified.answer,
    outcome: verified.outcome,
    suggestConsultation: verified.suggestConsultation,
    consultationUrl: CONSULTATION_PATH,
    intent: context.intent,
    sessionId: activeSessionId,
    mode: verified.outcome === 'fallback_error' ? 'fallback' : 'gemini',
    model,
    latencyMs,
  };

  return jsonResponse(payload, 200);
}
