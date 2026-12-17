import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { CHATBOT_CONFIG } from '@/app/api/chat/_chatbot/config';

interface ChatRequestBody {
  message?: unknown;
}

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

export async function POST(request: NextRequest) {
  const startedAt = performance.now();
  let body: ChatRequestBody;

  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400);
    }
    body = parsed as ChatRequestBody;
  } catch {
    return jsonResponse(
      { error: 'Dữ liệu gửi lên không đúng định dạng JSON.' },
      400
    );
  }

  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (!message) {
    return jsonResponse({ error: 'Vui lòng nhập nội dung câu hỏi.' }, 400);
  }

  if (message.length > CHATBOT_CONFIG.maxMessageLength) {
    return jsonResponse(
      {
        error: `Nội dung câu hỏi không được vượt quá ${CHATBOT_CONFIG.maxMessageLength} ký tự.`,
      },
      400
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  if (!apiKey) {
    return jsonResponse({
      reply:
        'Cảm ơn bạn đã liên hệ Trung tâm Anh ngữ Global Link! Hiện hệ thống đang ở chế độ khung mẫu (chưa cấu hình GEMINI_API_KEY). Bạn có thể để lại thông tin hoặc liên hệ bộ phận tư vấn tuyển sinh để được hỗ trợ chi tiết.',
      mode: 'mock',
      model,
      latencyMs: Math.round(performance.now() - startedAt),
    });
  }

  const geminiStartedAt = performance.now();

  try {
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model,
      contents: message,
      config: {
        systemInstruction:
          'Bạn là trợ lý tư vấn tuyển sinh thân thiện của Trung tâm Anh ngữ Global Link. Hãy trả lời ngắn gọn, rõ ràng bằng tiếng Việt.',
        temperature: CHATBOT_CONFIG.temperature,
        httpOptions: {
          timeout: CHATBOT_CONFIG.geminiTimeoutMs,
        },
      },
    });

    const latencyMs = Math.round(performance.now() - geminiStartedAt);
    const reply =
      response.text?.trim() ||
      'Xin lỗi, tôi chưa thể tạo câu trả lời lúc này. Vui lòng thử lại sau.';

    return jsonResponse({
      reply,
      mode: 'gemini',
      model,
      latencyMs,
    });
  } catch (error) {
    const latencyMs = Math.round(performance.now() - geminiStartedAt);
    const maybeStatus =
      error && typeof error === 'object' && 'status' in error
        ? (error as { status?: unknown }).status
        : undefined;

    console.error('Lỗi gọi Gemini API (GL-43 spike):', {
      name: error instanceof Error ? error.name : 'UnknownError',
      status: typeof maybeStatus === 'number' ? maybeStatus : undefined,
    });

    return jsonResponse(
      {
        error: 'Đã xảy ra lỗi khi xử lý yêu cầu tư vấn.',
        mode: 'error',
        model,
        latencyMs,
      },
      500
    );
  }
}
