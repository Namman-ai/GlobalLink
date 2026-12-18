import { calculateAgeInVietnam } from '@/lib/api/validators';
import { calculateAmountDue } from '@/services/enrollments.service';
import type { ClassStatus } from '@/types/database';

export interface FeePreviewResult {
  valid: boolean;
  discountPercent: number | null;
  discountAmount: number | null;
  amountDue: number | null;
  error: string | null;
}

/**
 * Tính trước học phí áp dụng, tiền giảm và số phải thu từ chuỗi nhập mức giảm (0–50%).
 * Dùng chung công thức `calculateAmountDue` để khớp tuyệt đối với PostgreSQL `create_enrollment`.
 */
export function calculateFeePreview(
  appliedFee: number,
  rawDiscountInput: string
): FeePreviewResult {
  const normalizedFee =
    typeof appliedFee === 'number' && Number.isFinite(appliedFee) && appliedFee >= 0
      ? Math.round(appliedFee)
      : 0;

  const trimmed = rawDiscountInput.trim().replace(',', '.');
  if (trimmed === '') {
    const amountDue = calculateAmountDue(normalizedFee, 0);
    return {
      valid: true,
      discountPercent: 0,
      discountAmount: Math.max(0, normalizedFee - amountDue),
      amountDue,
      error: null,
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return {
      valid: false,
      discountPercent: null,
      discountAmount: null,
      amountDue: null,
      error: 'Mức giảm phải là số từ 0 đến 50%.',
    };
  }

  if (parsed < 0) {
    return {
      valid: false,
      discountPercent: null,
      discountAmount: null,
      amountDue: null,
      error: 'Mức giảm không được nhỏ hơn 0%. Hãy nhập từ 0 đến 50%.',
    };
  }

  if (parsed > 50) {
    return {
      valid: false,
      discountPercent: null,
      discountAmount: null,
      amountDue: null,
      error: 'Mức giảm vượt 50%. Hãy nhập từ 0 đến 50%.',
    };
  }

  const roundedPercent = Math.round(parsed * 100) / 100;
  const amountDue = calculateAmountDue(normalizedFee, roundedPercent);
  return {
    valid: true,
    discountPercent: roundedPercent,
    discountAmount: Math.max(0, normalizedFee - amountDue),
    amountDue,
    error: null,
  };
}

export interface EligibilityStudentInput {
  full_name: string;
  date_of_birth: string;
  active_guardian_count: number;
}

export interface EligibilityClassInput {
  code: string;
  status: ClassStatus;
  max_students: number;
  remaining_seats: number;
}

export type EligibilityEvaluation =
  | { eligible: true }
  | {
      eligible: false;
      reason:
        | 'DUPLICATE_ENROLLMENT'
        | 'CLASS_NOT_ENROLLING'
        | 'CLASS_FULL'
        | 'GUARDIAN_REQUIRED';
      title: string;
      message: string;
      existingEnrollmentId?: string;
    };

const NON_ENROLLING_TITLES: Record<Exclude<ClassStatus, 'enrolling'>, string> = {
  preparing: 'Lớp chưa mở tuyển sinh',
  in_progress: 'Lớp đã bắt đầu học',
  completed: 'Lớp đã kết thúc',
  cancelled: 'Lớp đã hủy',
};

/**
 * Đánh giá các điều kiện đăng ký (BR05, BR06, BR07, BR08) trước khi cho phép xác nhận.
 */
export function evaluateEnrollmentEligibility(params: {
  student: EligibilityStudentInput;
  classItem: EligibilityClassInput;
  existingEnrollmentId?: string | null;
  referenceDate?: Date;
}): EligibilityEvaluation {
  const { student, classItem, existingEnrollmentId, referenceDate } = params;

  if (existingEnrollmentId) {
    return {
      eligible: false,
      reason: 'DUPLICATE_ENROLLMENT',
      title: 'Học viên đã đăng ký lớp này',
      message: 'Hãy mở đăng ký hiện có để xem chi tiết.',
      existingEnrollmentId,
    };
  }

  if (classItem.status !== 'enrolling') {
    return {
      eligible: false,
      reason: 'CLASS_NOT_ENROLLING',
      title: NON_ENROLLING_TITLES[classItem.status],
      message: 'Lớp này không nhận đăng ký mới dù vẫn còn chỗ.',
    };
  }

  if (classItem.remaining_seats <= 0) {
    return {
      eligible: false,
      reason: 'CLASS_FULL',
      title: `Lớp đã đủ ${classItem.max_students} học viên`,
      message: `Chọn lớp khác còn chỗ cho ${student.full_name}.`,
    };
  }

  const age = calculateAgeInVietnam(
    student.date_of_birth,
    referenceDate ?? new Date()
  );
  if (
    Number.isFinite(age) &&
    age < 18 &&
    student.active_guardian_count <= 0
  ) {
    return {
      eligible: false,
      reason: 'GUARDIAN_REQUIRED',
      title: 'Cần người giám hộ',
      message:
        'Học viên chưa đủ 18 tuổi vào ngày đăng ký. Bổ sung người giám hộ trước khi tiếp tục.',
    };
  }

  return { eligible: true };
}

export type SubmitErrorKind =
  | 'class_full_race'
  | 'duplicate'
  | 'class_not_enrolling'
  | 'guardian_required'
  | 'invalid_discount'
  | 'uncertain_reconcile'
  | 'generic_error';

/**
 * Phân loại lỗi khi gửi `POST /api/enrollments` (bao gồm lỗi 5xx / mất kết nối cần đối chiếu lại).
 */
export function classifySubmitError(error: {
  code?: string;
  status?: number;
  isNetworkOrTimeout?: boolean;
}): SubmitErrorKind {
  if (error.isNetworkOrTimeout || (error.status !== undefined && error.status >= 500)) {
    return 'uncertain_reconcile';
  }

  switch (error.code) {
    case 'CLASS_FULL':
      return 'class_full_race';
    case 'DUPLICATE_ENROLLMENT':
      return 'duplicate';
    case 'CLASS_NOT_ENROLLING':
      return 'class_not_enrolling';
    case 'GUARDIAN_REQUIRED':
      return 'guardian_required';
    case 'INVALID_DISCOUNT':
      return 'invalid_discount';
    default:
      return 'generic_error';
  }
}
