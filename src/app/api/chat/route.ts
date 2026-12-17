import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { createPublicClient } from '@/lib/supabase/public';
import {
  buildDataUnavailableReply,
  buildFallbackNoDataReply,
  buildGreetingReply,
  buildPublicContextText,
  buildRegistrationGuideReply,
  buildSystemInstruction,
  classifyQuestion,
  verifyAnswerAllowlist,
  type PublicContext,
  type PublicCourseRow,
  type PublicOpenClassRow,
} from '@/lib/chatbot/policy';
import {
  GEMINI_TIMEOUT_MS,
  MAX_MESSAGE_LENGTH,
  RequestTimeoutError,
  checkInputSafety,
  checkRateLimit,
  getClientRateLimitKey,
  isQuotaOrRateLimitError,
  sanitizeUserMessage,
  withTimeout,
} from '@/lib/chatbot/security';

interface ChatRequestBody {
  message?: unknown;
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
};

function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  extraHeaders?: Record<string, string>
) {
  return NextResponse.json(body, {
    status,
    headers: {
      ...NO_STORE_HEADERS,
      ...(extraHeaders ?? {}),
    },
  });
}

async function loadPublicChatbotContext(): Promise<PublicContext> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      courses: [],
      openClasses: [],
      dataStatus: 'unconfigured',
    };
  }

  try {
    const supabase = createPublicClient();

    // BR14, NFR10: Chỉ truy vấn hai view công khai, không đọc trực tiếp bảng nội bộ.
    const [coursesResult, classesResult] = await Promise.all([
      supabase
        .from('public_courses')
        .select('id, name, description, level, duration, tuition_fee')
        .order('name', { ascending: true }),
      supabase
        .from('public_open_classes')
        .select('*')
        .order('start_date', { ascending: true }),
    ]);

    if (coursesResult.error || classesResult.error) {
      console.error('Không thể tải view công khai cho chatbot:', {
        coursesError: coursesResult.error?.message,
        classesError: classesResult.error?.message,
      });
      return {
        courses: [],
        openClasses: [],
        dataStatus: 'error',
      };
    }

    return {
      courses: (coursesResult.data ?? []) as PublicCourseRow[],
      openClasses: (classesResult.data ?? []) as PublicOpenClassRow[],
      dataStatus: 'ok',
    };
  } catch (error) {
    console.error('Lỗi kết nối Supabase công khai:', error);
    return {
      courses: [],
      openClasses: [],
      dataStatus: 'error',
    };
  }
}

export async function POST(request: NextRequest) {
  const rateLimit = checkRateLimit(getClientRateLimitKey(request));
  if (!rateLimit.allowed) {
    return jsonResponse(
      {
        error: `Bạn đang gửi tin nhắn hơi nhanh. Vui lòng chờ khoảng ${rateLimit.retryAfterSeconds} giây rồi thử lại, hoặc gửi yêu cầu tư vấn tại trang /tu-van.`,
      },
      429,
      { 'Retry-After': String(rateLimit.retryAfterSeconds) }
    );
  }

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

  const rawMessage = typeof body.message === 'string' ? body.message : '';
  const message = sanitizeUserMessage(rawMessage);

  if (!message) {
    return jsonResponse({ error: 'Vui lòng nhập nội dung câu hỏi.' }, 400);
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return jsonResponse(
      {
        error: `Câu hỏi tối đa ${MAX_MESSAGE_LENGTH} ký tự. Bạn vui lòng rút gọn lại nhé.`,
      },
      400
    );
  }

  // BR15, BR18, TC21, TC22: Chặn yêu cầu dữ liệu cá nhân, prompt injection & cảnh báo PII.
  const safety = checkInputSafety(message);
  if (!safety.safe) {
    return jsonResponse({
      reply: safety.reply,
      mode: 'guardrail',
      blockedReason: safety.reason,
    });
  }

  const topic = classifyQuestion(message);
  if (topic === 'greeting') {
    return jsonResponse({
      reply: buildGreetingReply(),
      mode: 'rule',
    });
  }

  const context = await loadPublicChatbotContext();

  if (topic === 'contact' && context.dataStatus !== 'ok') {
    return jsonResponse({
      reply: buildRegistrationGuideReply(),
      mode: 'rule',
      dataStatus: context.dataStatus,
    });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return jsonResponse({
      reply:
        'Cảm ơn bạn đã liên hệ Trung tâm Anh ngữ Global Link! Hiện hệ thống đang ở chế độ khung mẫu (chưa cấu hình GEMINI_API_KEY). Bạn có thể gửi biểu mẫu yêu cầu tư vấn tại trang /tu-van để nhân viên hỗ trợ trực tiếp.',
      mode: 'mock',
      dataStatus: context.dataStatus,
      coursesCount: context.courses.length,
      openClassesCount: context.openClasses.length,
    });
  }

  // BR16, TC20: Không gọi Gemini đoán mò khi không truy xuất được dữ liệu nguồn.
  if (context.dataStatus !== 'ok') {
    return jsonResponse({
      reply: buildDataUnavailableReply(),
      mode: 'fallback',
      dataStatus: context.dataStatus,
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
    const contextText = buildPublicContextText(message, context);

    const response = await withTimeout(
      ai.models.generateContent({
        model,
        contents: message,
        config: {
          systemInstruction: buildSystemInstruction(contextText),
          temperature: 0.1,
        },
      }),
      GEMINI_TIMEOUT_MS
    );

    const rawReply = response.text?.trim();
    if (!rawReply) {
      return jsonResponse({
        reply: buildFallbackNoDataReply(),
        mode: 'fallback',
        dataStatus: context.dataStatus,
      });
    }

    const verification = verifyAnswerAllowlist(rawReply, context);

    return jsonResponse({
      reply: verification.safeReply,
      mode: verification.passed ? 'gemini' : 'fallback',
      dataStatus: context.dataStatus,
      ...(verification.passed ? {} : { fallbackReason: verification.reason }),
    });
  } catch (error) {
    if (error instanceof RequestTimeoutError) {
      console.error('Gemini API quá thời gian chờ.');
      return jsonResponse(
        {
          error:
            'Hệ thống tư vấn phản hồi quá lâu. Bạn vui lòng thử lại hoặc gửi biểu mẫu yêu cầu tư vấn tại trang /tu-van.',
        },
        504
      );
    }

    if (isQuotaOrRateLimitError(error)) {
      console.error('Gemini API vượt hạn mức hoặc giới hạn tần suất.');
      return jsonResponse(
        {
          error:
            'Dịch vụ AI tạm hết hạn mức hoặc đang quá tải. Bạn vui lòng thử lại sau hoặc gửi biểu mẫu yêu cầu tư vấn tại trang /tu-van.',
        },
        503
      );
    }

    console.error('Lỗi khi gọi Gemini API (đã ẩn chi tiết nhạy cảm).');
    return jsonResponse(
      {
        error:
          'Dịch vụ tư vấn tự động đang tạm gián đoạn. Bạn vui lòng thử lại sau hoặc gửi biểu mẫu yêu cầu tư vấn tại trang /tu-van.',
      },
      500
    );
  }
}
