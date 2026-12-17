import { NextResponse } from 'next/server';
import { calculateAgeInVietnam, isValidUuid } from '@/lib/api/validators';
import { createClient } from '@/lib/supabase/server';
import {
  createEnrollment,
  EnrollmentRpcError,
} from '@/services/enrollments.service';

interface EnrollmentRequestBody {
  studentId?: unknown;
  classId?: unknown;
  discountPercent?: unknown;
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function mapRpcError(error: EnrollmentRpcError): { message: string; status: number } {
  switch (error.message) {
    case 'ENROLLMENT_FORBIDDEN':
      return { message: 'Tài khoản không có quyền đăng ký lớp.', status: 403 };
    case 'STUDENT_NOT_FOUND':
      return { message: 'Không tìm thấy học viên.', status: 404 };
    case 'CLASS_NOT_FOUND':
      return { message: 'Không tìm thấy lớp học.', status: 404 };
    case 'CLASS_NOT_OPEN_FOR_ENROLLMENT':
      return { message: 'Lớp hiện không ở trạng thái tuyển sinh.', status: 409 };
    case 'CLASS_FULL':
      return { message: 'Lớp đã đủ sĩ số, không thể đăng ký thêm.', status: 409 };
    case 'ENROLLMENT_DUPLICATE':
      return { message: 'Học viên đã đăng ký lớp này.', status: 409 };
    case 'GUARDIAN_REQUIRED':
      return {
        message: 'Học viên dưới 18 tuổi cần có ít nhất một phụ huynh hoặc người giám hộ đang hoạt động.',
        status: 422,
      };
    case 'COURSE_UNAVAILABLE':
      return { message: 'Khóa học không tồn tại hoặc đã ngừng hoạt động.', status: 409 };
    case 'INVALID_DISCOUNT_PERCENT':
      return { message: 'Mức giảm phải nằm trong khoảng từ 0 đến 50%.', status: 400 };
    case 'ENROLLMENT_INVALID_INPUT':
      return { message: 'Thông tin đăng ký không hợp lệ.', status: 400 };
    default:
      return { message: 'Không thể tạo đăng ký lớp lúc này.', status: 500 };
  }
}

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return errorResponse('Bạn cần đăng nhập để thực hiện đăng ký lớp.', 401);
  }

  let body: EnrollmentRequestBody;
  try {
    body = (await request.json()) as EnrollmentRequestBody;
  } catch {
    return errorResponse('Nội dung yêu cầu không phải JSON hợp lệ.', 400);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return errorResponse('Dữ liệu đăng ký không hợp lệ.', 400);
  }

  if (!isValidUuid(body.studentId) || !isValidUuid(body.classId)) {
    return errorResponse('Mã học viên hoặc mã lớp không hợp lệ.', 400);
  }

  const studentId = body.studentId.trim();
  const classId = body.classId.trim();
  const discountPercent = body.discountPercent === undefined ? 0 : body.discountPercent;

  if (
    typeof discountPercent !== 'number' ||
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 50
  ) {
    return errorResponse('Mức giảm phải là số từ 0 đến 50%.', 400);
  }

  // API-level authorization. The RPC repeats this check to prevent bypassing the API.
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    return errorResponse('Không thể xác minh quyền của tài khoản.', 500);
  }

  if (!profile || profile.is_active !== true || profile.role !== 'advisor') {
    return errorResponse('Chỉ nhân viên Tư vấn đang hoạt động mới được đăng ký lớp.', 403);
  }

  // BR08 is checked at the API as specified in GL-62, then checked again by the RPC.
  const { data: student, error: studentError } = await supabase
    .from('students')
    .select('date_of_birth')
    .eq('id', studentId)
    .maybeSingle();

  if (studentError) {
    return errorResponse('Không thể kiểm tra hồ sơ học viên.', 500);
  }
  if (!student) {
    return errorResponse('Không tìm thấy học viên.', 404);
  }

  if (calculateAgeInVietnam(student.date_of_birth) < 18) {
    const { data: guardian, error: guardianError } = await supabase
      .from('guardians')
      .select('id')
      .eq('student_id', studentId)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    if (guardianError) {
      return errorResponse('Không thể kiểm tra thông tin người giám hộ.', 500);
    }
    if (!guardian) {
      return errorResponse(
        'Học viên dưới 18 tuổi cần có ít nhất một phụ huynh hoặc người giám hộ đang hoạt động.',
        422
      );
    }
  }

  try {
    const enrollmentId = await createEnrollment(supabase, {
      studentId,
      classId,
      discountPercent,
    });

    const { data: enrollment } = await supabase
      .from('enrollments')
      .select('amount_due')
      .eq('id', enrollmentId)
      .maybeSingle();

    return NextResponse.json(
      {
        data: {
          enrollmentId,
          amountDue: enrollment?.amount_due ?? null,
        },
        message: 'Đăng ký lớp thành công.',
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof EnrollmentRpcError) {
      const mapped = mapRpcError(error);
      return errorResponse(mapped.message, mapped.status);
    }

    return errorResponse('Đã xảy ra lỗi khi tạo đăng ký lớp.', 500);
  }
}
