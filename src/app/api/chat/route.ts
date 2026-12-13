import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';

interface ChatRequestBody {
  message?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ChatRequestBody;
    const message = body.message?.trim();

    if (!message) {
      return NextResponse.json(
        { error: 'Vui lòng nhập nội dung câu hỏi.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        reply:
          'Cảm ơn bạn đã liên hệ Trung tâm Anh ngữ Global Link! Hiện hệ thống đang ở chế độ khung mẫu (chưa cấu hình GEMINI_API_KEY). Bạn có thể để lại thông tin hoặc liên hệ bộ phận tư vấn tuyển sinh để được hỗ trợ chi tiết.',
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Bạn là trợ lý tư vấn tuyển sinh thân thiện của Trung tâm Anh ngữ Global Link. Hãy trả lời ngắn gọn, rõ ràng bằng tiếng Việt cho câu hỏi sau của khách hàng/phụ huynh: ${message}`,
    });

    return NextResponse.json({
      reply:
        response.text ??
        'Xin lỗi, tôi chưa thể tạo câu trả lời lúc này. Vui lòng thử lại sau.',
    });
  } catch {
    return NextResponse.json(
      { error: 'Đã xảy ra lỗi khi xử lý yêu cầu tư vấn.' },
      { status: 500 }
    );
  }
}
