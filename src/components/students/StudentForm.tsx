'use client';

import { useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  FormField,
  TextInput,
} from '@/components/ui';
import { calculateAgeInVietnam } from '@/lib/api/validators';
import type { Guardian, Student } from '@/types/database';
import { readApiResponse } from './format';

export interface StudentFormProps {
  mode: 'create' | 'edit';
  initialStudent?: Student | null;
  onCancel: () => void;
  onSaved: (student: Student, message: string) => void;
}

const STUDENT_CODE_REGEX = /^[A-Z0-9._-]+$/;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const PHONE_CHAR_REGEX = /^[0-9+\-.\s()]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isValidCalendarDateClient(value: string): boolean {
  const match = ISO_DATE_REGEX.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

function getTodayIsoInVietnam(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function StudentForm({
  mode,
  initialStudent,
  onCancel,
  onSaved,
}: StudentFormProps) {
  const initStudentCode = initialStudent?.student_code ?? '';
  const initFullName = initialStudent?.full_name ?? '';
  const initDateOfBirth = initialStudent?.date_of_birth ?? '';
  const initPhone = initialStudent?.phone ?? '';
  const initEmail = initialStudent?.email ?? '';

  const [studentCode, setStudentCode] = useState(initStudentCode);
  const [fullName, setFullName] = useState(initFullName);
  const [dateOfBirth, setDateOfBirth] = useState(initDateOfBirth);
  const [phone, setPhone] = useState(initPhone);
  const [email, setEmail] = useState(initEmail);

  const [addGuardianWithStudent, setAddGuardianWithStudent] = useState(false);
  const [guardianFullName, setGuardianFullName] = useState('');
  const [guardianRelationship, setGuardianRelationship] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const trimmedDob = dateOfBirth.trim();
  const isDobValidForAge =
    isValidCalendarDateClient(trimmedDob) &&
    Number(trimmedDob.slice(0, 4)) >= 1900 &&
    trimmedDob <= getTodayIsoInVietnam();
  const previewAge = isDobValidForAge
    ? calculateAgeInVietnam(trimmedDob)
    : null;
  const isMinorPreview =
    previewAge !== null && Number.isFinite(previewAge) && previewAge < 18;

  const isGuardianSectionActive =
    mode === 'create' && isMinorPreview && addGuardianWithStudent;

  const isDirty =
    studentCode !== initStudentCode ||
    fullName !== initFullName ||
    dateOfBirth !== initDateOfBirth ||
    phone !== initPhone ||
    email !== initEmail ||
    (isGuardianSectionActive &&
      (guardianFullName !== '' ||
        guardianRelationship !== '' ||
        guardianPhone !== '' ||
        guardianEmail !== ''));

  function clearFieldError(field: string) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
  }

  function requestLeave() {
    if (submitting) {
      return;
    }
    if (isDirty) {
      setConfirmLeaveOpen(true);
      return;
    }
    onCancel();
  }

  function validateClient(): boolean {
    const errors: Record<string, string> = {};

    const normalizedCode = studentCode.trim().toUpperCase();
    if (mode === 'edit' && !normalizedCode) {
      errors.student_code = 'Vui lòng nhập mã học viên.';
    } else if (normalizedCode.length > 50) {
      errors.student_code = 'Mã học viên không được vượt quá 50 ký tự.';
    } else if (normalizedCode && !STUDENT_CODE_REGEX.test(normalizedCode)) {
      errors.student_code =
        'Mã học viên chỉ gồm chữ cái không dấu, số và ký tự . _ -';
    }

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      errors.full_name = 'Vui lòng nhập họ và tên học viên.';
    } else if (trimmedName.length > 200) {
      errors.full_name = 'Họ và tên học viên không được vượt quá 200 ký tự.';
    }

    if (!trimmedDob) {
      errors.date_of_birth = 'Vui lòng chọn ngày sinh học viên.';
    } else if (!isValidCalendarDateClient(trimmedDob)) {
      errors.date_of_birth = 'Ngày sinh không tồn tại hoặc sai định dạng.';
    } else if (Number(trimmedDob.slice(0, 4)) < 1900) {
      errors.date_of_birth = 'Năm sinh phải từ 1900 trở đi.';
    } else if (trimmedDob > getTodayIsoInVietnam()) {
      errors.date_of_birth = 'Ngày sinh không được lớn hơn ngày hiện tại.';
    }

    const trimmedPhone = phone.trim();
    if (trimmedPhone.length > 0) {
      if (trimmedPhone.length > 30) {
        errors.phone = 'Số điện thoại không được vượt quá 30 ký tự.';
      } else if (!PHONE_CHAR_REGEX.test(trimmedPhone)) {
        errors.phone =
          'Số điện thoại chỉ được chứa chữ số, dấu +, -, ., dấu ngoặc hoặc khoảng trắng.';
      } else {
        const digits = trimmedPhone.replace(/\D/g, '').length;
        if (digits < 9 || digits > 15) {
          errors.phone = 'Số điện thoại phải gồm từ 9 đến 15 chữ số.';
        }
      }
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedEmail.length > 0) {
      if (trimmedEmail.length > 254) {
        errors.email = 'Email không được vượt quá 254 ký tự.';
      } else if (!EMAIL_REGEX.test(trimmedEmail)) {
        errors.email =
          'Nhập địa chỉ email đầy đủ, ví dụ hocvien@example.com.';
      }
    }

    if (isGuardianSectionActive) {
      const trimmedGuardianName = guardianFullName.trim();
      if (!trimmedGuardianName) {
        errors.guardian_full_name = 'Vui lòng nhập họ và tên người giám hộ.';
      } else if (trimmedGuardianName.length > 200) {
        errors.guardian_full_name =
          'Họ và tên người giám hộ không được vượt quá 200 ký tự.';
      }

      const trimmedGuardianRelationship = guardianRelationship.trim();
      if (!trimmedGuardianRelationship) {
        errors.guardian_relationship = 'Vui lòng nhập quan hệ với học viên.';
      } else if (trimmedGuardianRelationship.length > 100) {
        errors.guardian_relationship =
          'Quan hệ với học viên không được vượt quá 100 ký tự.';
      }

      const trimmedGuardianPhone = guardianPhone.trim();
      if (!trimmedGuardianPhone) {
        errors.guardian_phone = 'Vui lòng nhập số điện thoại người giám hộ.';
      } else if (trimmedGuardianPhone.length > 30) {
        errors.guardian_phone =
          'Số điện thoại người giám hộ không được vượt quá 30 ký tự.';
      } else if (!PHONE_CHAR_REGEX.test(trimmedGuardianPhone)) {
        errors.guardian_phone =
          'Số điện thoại chỉ được chứa chữ số, dấu +, -, ., dấu ngoặc hoặc khoảng trắng.';
      } else {
        const gDigits = trimmedGuardianPhone.replace(/\D/g, '').length;
        if (gDigits < 9 || gDigits > 15) {
          errors.guardian_phone = 'Số điện thoại phải gồm từ 9 đến 15 chữ số.';
        }
      }

      const trimmedGuardianEmail = guardianEmail.trim().toLowerCase();
      if (trimmedGuardianEmail.length > 0) {
        if (trimmedGuardianEmail.length > 254) {
          errors.guardian_email = 'Email không được vượt quá 254 ký tự.';
        } else if (!EMAIL_REGEX.test(trimmedGuardianEmail)) {
          errors.guardian_email =
            'Nhập địa chỉ email đầy đủ, ví dụ phuhuynh@example.com.';
        }
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);

    if (!validateClient()) {
      return;
    }

    setSubmitting(true);
    try {
      const endpoint =
        mode === 'create'
          ? '/api/students'
          : `/api/students/${initialStudent?.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';
      const normalizedCode = studentCode.trim().toUpperCase();

      const payload: Record<string, unknown> = {
        full_name: fullName.trim(),
        date_of_birth: trimmedDob,
        phone: phone.trim() || null,
        email: email.trim().toLowerCase() || null,
      };

      if (mode === 'create') {
        if (normalizedCode) {
          payload.student_code = normalizedCode;
        }
      } else {
        payload.student_code = normalizedCode;
      }

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await readApiResponse<Student>(response);
      if (!result.ok) {
        if (result.error.field) {
          setFieldErrors((prev) => ({
            ...prev,
            [result.error.field!]: result.error.message,
          }));
        } else {
          setSubmitError(result.error.message);
        }
        return;
      }

      if (isGuardianSectionActive) {
        try {
          const guardianRes = await fetch(
            `/api/students/${result.data.id}/guardians`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                full_name: guardianFullName.trim(),
                relationship: guardianRelationship.trim(),
                phone: guardianPhone.trim(),
                email: guardianEmail.trim().toLowerCase() || null,
              }),
            }
          );
          const guardianResult = await readApiResponse<Guardian>(guardianRes);
          if (!guardianResult.ok) {
            onSaved(
              result.data,
              `Đã tạo hồ sơ học viên "${result.data.full_name}" (${result.data.student_code}), nhưng chưa lưu được người giám hộ (${guardianResult.error.message}). Vui lòng thêm lại tại hồ sơ học viên.`
            );
            return;
          }

          onSaved(
            result.data,
            `Đã tạo hồ sơ học viên "${result.data.full_name}" (${result.data.student_code}) kèm người giám hộ "${guardianResult.data.full_name}".`
          );
          return;
        } catch {
          onSaved(
            result.data,
            `Đã tạo hồ sơ học viên "${result.data.full_name}" (${result.data.student_code}), nhưng chưa lưu được người giám hộ do lỗi kết nối. Vui lòng thêm lại tại hồ sơ học viên.`
          );
          return;
        }
      }

      onSaved(
        result.data,
        mode === 'create'
          ? `Đã tạo hồ sơ học viên "${result.data.full_name}" (${result.data.student_code}).`
          : `Đã cập nhật hồ sơ học viên "${result.data.full_name}".`
      );
    } catch {
      setSubmitError(
        'Thông tin bạn vừa nhập vẫn còn trên biểu mẫu. Kiểm tra kết nối rồi thử lưu lại.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <button
        type="button"
        onClick={requestLeave}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>
          {mode === 'create' ? 'Về danh sách học viên' : 'Về hồ sơ học viên'}
        </span>
      </button>

      <div className="glass-content rounded-3xl p-6 sm:p-7">
        <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
          {mode === 'create' ? 'Thêm học viên' : 'Chỉnh sửa hồ sơ học viên'}
        </h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          {mode === 'create'
            ? 'Nhập thông tin hồ sơ học viên mới. Có thể để trống mã học viên để hệ thống tự sinh.'
            : 'Cập nhật thông tin liên hệ và ngày sinh của học viên.'}
        </p>

        {submitError && (
          <AlertBanner
            variant="error"
            title="Chưa lưu được thay đổi"
            message={submitError}
            className="mt-4"
          />
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField
              htmlFor="student-code"
              label="Mã học viên"
              required={mode === 'edit'}
              hint={
                mode === 'create'
                  ? 'Không bắt buộc — để trống để tự sinh (VD: HV-2026-011).'
                  : 'Mã duy nhất định danh học viên.'
              }
              error={fieldErrors.student_code}
            >
              <TextInput
                id="student-code"
                value={studentCode}
                onChange={(event) => {
                  setStudentCode(event.target.value);
                  clearFieldError('student_code');
                }}
                placeholder="Ví dụ: HV-2026-011"
                maxLength={50}
                hasError={Boolean(fieldErrors.student_code)}
                disabled={submitting}
                className="font-mono uppercase"
              />
            </FormField>

            <FormField
              htmlFor="student-dob"
              label="Ngày sinh"
              required
              hint={
                previewAge !== null
                  ? `Tuổi hiện tại: ${previewAge} tuổi`
                  : 'Dùng để kiểm tra điều kiện người giám hộ (BR08).'
              }
              error={fieldErrors.date_of_birth}
            >
              <TextInput
                id="student-dob"
                type="date"
                value={dateOfBirth}
                max={getTodayIsoInVietnam()}
                min="1900-01-01"
                onChange={(event) => {
                  setDateOfBirth(event.target.value);
                  clearFieldError('date_of_birth');
                }}
                hasError={Boolean(fieldErrors.date_of_birth)}
                disabled={submitting}
              />
            </FormField>
          </div>

          <FormField
            htmlFor="student-full-name"
            label="Họ và tên học viên"
            required
            error={fieldErrors.full_name}
          >
            <TextInput
              id="student-full-name"
              value={fullName}
              onChange={(event) => {
                setFullName(event.target.value);
                clearFieldError('full_name');
              }}
              placeholder="Ví dụ: Trần Hoàng Nam"
              maxLength={200}
              hasError={Boolean(fieldErrors.full_name)}
              disabled={submitting}
            />
          </FormField>

          {isMinorPreview && (
            <div className="space-y-4">
              <AlertBanner
                variant="warning"
                title="Lưu ý học viên dưới 18 tuổi (BR08)"
                message={`Học viên hiện ${previewAge} tuổi. Theo quy tắc BR08, học viên dưới 18 tuổi cần có ít nhất một phụ huynh hoặc người giám hộ đang hoạt động trước khi thực hiện đăng ký lớp.`}
              />

              {mode === 'create' && (
                <div className="glass-decorative rounded-2xl p-4">
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-[var(--foreground)]">
                    <input
                      type="checkbox"
                      checked={addGuardianWithStudent}
                      onChange={(event) =>
                        setAddGuardianWithStudent(event.target.checked)
                      }
                      disabled={submitting}
                      className="h-4 w-4 rounded border-[var(--input)] accent-[var(--primary)]"
                    />
                    <span>Thêm ngay thông tin người giám hộ kèm hồ sơ</span>
                  </label>

                  {addGuardianWithStudent && (
                    <div className="mt-4 space-y-4 border-t border-[var(--border)] pt-4">
                      <FormField
                        htmlFor="student-guardian-full-name"
                        label="Họ và tên người giám hộ"
                        required
                        error={fieldErrors.guardian_full_name}
                      >
                        <TextInput
                          id="student-guardian-full-name"
                          value={guardianFullName}
                          onChange={(event) => {
                            setGuardianFullName(event.target.value);
                            clearFieldError('guardian_full_name');
                          }}
                          placeholder="Ví dụ: Nguyễn Thảo Vy"
                          maxLength={200}
                          hasError={Boolean(fieldErrors.guardian_full_name)}
                          disabled={submitting}
                        />
                      </FormField>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <FormField
                          htmlFor="student-guardian-relationship"
                          label="Quan hệ với học viên"
                          required
                          hint="Ví dụ: Mẹ, Cha, Cô, Chú."
                          error={fieldErrors.guardian_relationship}
                        >
                          <TextInput
                            id="student-guardian-relationship"
                            value={guardianRelationship}
                            onChange={(event) => {
                              setGuardianRelationship(event.target.value);
                              clearFieldError('guardian_relationship');
                            }}
                            placeholder="Ví dụ: Mẹ"
                            maxLength={100}
                            hasError={Boolean(
                              fieldErrors.guardian_relationship
                            )}
                            disabled={submitting}
                          />
                        </FormField>

                        <FormField
                          htmlFor="student-guardian-phone"
                          label="Số điện thoại người giám hộ"
                          required
                          hint="Bắt buộc, 9–15 chữ số."
                          error={fieldErrors.guardian_phone}
                        >
                          <TextInput
                            id="student-guardian-phone"
                            type="tel"
                            value={guardianPhone}
                            onChange={(event) => {
                              setGuardianPhone(event.target.value);
                              clearFieldError('guardian_phone');
                            }}
                            placeholder="Ví dụ: 0988111205"
                            maxLength={30}
                            hasError={Boolean(fieldErrors.guardian_phone)}
                            disabled={submitting}
                          />
                        </FormField>
                      </div>

                      <FormField
                        htmlFor="student-guardian-email"
                        label="Email người giám hộ"
                        hint="Không bắt buộc."
                        error={fieldErrors.guardian_email}
                      >
                        <TextInput
                          id="student-guardian-email"
                          type="email"
                          value={guardianEmail}
                          onChange={(event) => {
                            setGuardianEmail(event.target.value);
                            clearFieldError('guardian_email');
                          }}
                          placeholder="Ví dụ: phuhuynh@example.com"
                          maxLength={254}
                          hasError={Boolean(fieldErrors.guardian_email)}
                          disabled={submitting}
                        />
                      </FormField>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField
              htmlFor="student-phone"
              label="Số điện thoại"
              hint="Không bắt buộc, 9–15 chữ số."
              error={fieldErrors.phone}
            >
              <TextInput
                id="student-phone"
                type="tel"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  clearFieldError('phone');
                }}
                placeholder="Ví dụ: 0912345011"
                maxLength={30}
                hasError={Boolean(fieldErrors.phone)}
                disabled={submitting}
              />
            </FormField>

            <FormField
              htmlFor="student-email"
              label="Email"
              hint="Không bắt buộc."
              error={fieldErrors.email}
            >
              <TextInput
                id="student-email"
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  clearFieldError('email');
                }}
                placeholder="Ví dụ: hocvien@example.com"
                maxLength={254}
                hasError={Boolean(fieldErrors.email)}
                disabled={submitting}
              />
            </FormField>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] pt-5 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={requestLeave}
              disabled={submitting}
              className="w-full sm:w-auto"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              loadingText="Đang lưu..."
              className="w-full sm:w-auto"
            >
              {submitError
                ? 'Thử lưu lại'
                : mode === 'create'
                  ? 'Lưu hồ sơ'
                  : 'Lưu thay đổi'}
            </Button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={confirmLeaveOpen}
        title="Bỏ thay đổi chưa lưu?"
        description="Nếu rời trang, bạn sẽ mất những thay đổi vừa nhập."
        confirmLabel="Bỏ thay đổi"
        cancelLabel="Tiếp tục sửa"
        variant="danger"
        onConfirm={() => {
          setConfirmLeaveOpen(false);
          onCancel();
        }}
        onCancel={() => setConfirmLeaveOpen(false)}
      />
    </div>
  );
}
