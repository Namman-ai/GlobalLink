import { NextRequest, NextResponse } from 'next/server';
import { createPublicClient } from '@/lib/supabase/public';

interface ConsultationRequestBody {
  full_name?: unknown;
  phone?: unknown;
  email?: unknown;
  content?: unknown;
  consent_to_contact?: unknown;
  website?: unknown; // Trường ẩn chống bot (honeypot)
}

interface FieldErrors {
  full_name?: string;
  phone?: string;
  email?: string;
  content?: string;
  consent_to_contact?: string;
}

const PHONE_REGEX = /^(?:\+84|84|0)\d{8,10}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  return NextResponse.json({
    data: [],
    message: 'Consultations API endpoint placeholder',
  });
}

export async function POST(request: NextRequest) {
  let body: ConsultationRequestBody;

  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json(
        { error: 'Dữ liệu gửi lên không hợp lệ.' },
        { status: 400 }
      );
    }
    body = parsed as ConsultationRequestBody;
  } catch {
    return NextResponse.json(
      { error: 'Dữ liệu gửi lên không đúng định dạng JSON.' },
      { status: 400 }
    );
  }

  // Trường ẩn chống bot: nếu có giá trị thì trả thành công giả nhưng không ghi vào DB.
  const honeypot =
    typeof body.website === 'string' ? body.website.trim() : '';
  if (honeypot.length > 0) {
    return NextResponse.json(
      {
        message:
          'Yêu cầu tư vấn của bạn đã được ghi nhận. Nhân viên Global Link sẽ liên hệ lại sớm nhất.',
        status: 'new',
      },
      { status: 201 }
    );
  }

  const fullName =
    typeof body.full_name === 'string' ? body.full_name.trim() : '';
  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const normalizedPhone = rawPhone.replace(/[\s.-]/g, '');
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  const consentToContact = body.consent_to_contact === true;

  const fieldErrors: FieldErrors = {};

  if (fullName.length < 2 || fullName.length > 120) {
    fieldErrors.full_name = 'Vui lòng nhập họ và tên (từ 2 đến 120 ký tự).';
  }

  if (!normalizedPhone || !PHONE_REGEX.test(normalizedPhone)) {
    fieldErrors.phone =
      'Vui lòng nhập số điện thoại hợp lệ (ví dụ: 0901234567 hoặc +84901234567).';
  }

  if (email.length > 0 && (email.length > 254 || !EMAIL_REGEX.test(email))) {
    fieldErrors.email = 'Địa chỉ email không đúng định dạng.';
  }

  if (content.length < 10 || content.length > 1000) {
    fieldErrors.content =
      'Vui lòng nhập nội dung cần tư vấn (từ 10 đến 1000 ký tự).';
  }

  if (!consentToContact) {
    fieldErrors.consent_to_contact =
      'Bạn cần xác nhận đồng ý để trung tâm Global Link liên hệ lại.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      {
        error: 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại các trường bên dưới.',
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      {
        error:
          'Hệ thống tiếp nhận yêu cầu tư vấn đang tạm bảo trì (chưa cấu hình kết nối cơ sở dữ liệu). Bạn vui lòng thử lại sau.',
      },
      { status: 503 }
    );
  }

  try {
    const supabase = createPublicClient();

    // GL-63: Role anon chỉ có quyền INSERT đúng 5 cột và KHÔNG có quyền SELECT.
    // Không gọi .select() sau .insert() và không gửi cột status (mặc định là 'new').
    const { error } = await supabase.from('consult_requests').insert({
      full_name: fullName,
      phone: normalizedPhone,
      email: email.length > 0 ? email : null,
      content,
      consent_to_contact: true,
    });

    if (error) {
      console.error('Lỗi khi lưu yêu cầu tư vấn:', error.message);
      return NextResponse.json(
        {
          error:
            'Không thể lưu yêu cầu tư vấn lúc này. Bạn vui lòng thử lại sau.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message:
          'Gửi yêu cầu tư vấn thành công! Nhân viên Global Link sẽ liên hệ lại với bạn sớm nhất.',
        status: 'new',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Lỗi kết nối khi gửi yêu cầu tư vấn:', error);
    return NextResponse.json(
      {
        error:
          'Không thể kết nối máy chủ để gửi yêu cầu tư vấn. Bạn vui lòng thử lại sau.',
      },
      { status: 500 }
    );
  }
}
