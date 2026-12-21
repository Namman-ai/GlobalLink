'use client';

import { useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  FormField,
  SelectInput,
  TextInput,
} from '@/components/ui';
import type { StudentDetail } from '@/services/students.service';
import type { Guardian } from '@/types/database';
import { readApiResponse } from './format';

export interface GuardianFormProps {
  mode: 'create' | 'edit';
  student: Pick<
    StudentDetail,
    | 'id'
    | 'student_code'
    | 'full_name'
    | 'is_minor'
    | 'age'
    | 'active_guardian_count'
    | 'enrollments'
  >;
  initialGuardian?: Guardian | null;
  onCancel: () => void;
  onSaved: (guardian: Guardian, message: string) => void;
}

const PHONE_CHAR_REGEX = /^[0-9+\-.\s()]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const RELATIONSHIP_SUGGESTIONS = [
  'Mẹ',
  'Cha',
  'Ông',
  'Bà',
  'Cô',
  'Chú',
  'Bác',
  'Anh/Chị',
  'Người giám hộ hợp pháp',
] as const;

export function GuardianForm({
  mode,
  student,
  initialGuardian,
  onCancel,
  onSaved,
}: GuardianFormProps) {
  const initFullName = initialGuardian?.full_name ?? '';
  const initRelationship = initialGuardian?.relationship ?? '';
  const initPhone = initialGuardian?.phone ?? '';
  const initEmail = initialGuardian?.email ?? '';
  const initIsActive = initialGuardian ? initialGuardian.is_active : true;

  const [fullName, setFullName] = useState(initFullName);
  const [relationship, setRelationship] = useState(initRelationship);
  const [phone, setPhone] = useState(initPhone);
  const [email, setEmail] = useState(initEmail);
  const [isActive, setIsActive] = useState<boolean>(initIsActive);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const isDirty =
    fullName !== initFullName ||
    relationship !== initRelationship ||
    phone !== initPhone ||
    email !== initEmail ||
    (mode === 'edit' && isActive !== initIsActive);

  const isLastActiveGuardianForEnrolledMinor =
    mode === 'edit' &&
    student.is_minor &&
    student.enrollments.length > 0 &&
    student.active_guardian_count <= 1 &&
    Boolean(initialGuardian?.is_active);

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

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      errors.full_name = 'Vui lòng nhập họ và tên người giám hộ.';
    } else if (trimmedName.length > 200) {
      errors.full_name =
        'Họ và tên người giám hộ không được vượt quá 200 ký tự.';
    }

    const trimmedRelationship = relationship.trim();
    if (!trimmedRelationship) {
      errors.relationship = 'Vui lòng nhập quan hệ với học viên.';
    } else if (trimmedRelationship.length > 100) {
      errors.relationship =
        'Quan hệ với học viên không được vượt quá 100 ký tự.';
    }

    const trimmedPhone = phone.trim();
    if (!trimmedPhone) {
      errors.phone = 'Vui lòng nhập số điện thoại người giám hộ.';
    } else if (trimmedPhone.length > 30) {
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

    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedEmail.length > 0) {
      if (trimmedEmail.length > 254) {
        errors.email = 'Email không được vượt quá 254 ký tự.';
      } else if (!EMAIL_REGEX.test(trimmedEmail)) {
        errors.email =
          'Nhập địa chỉ email đầy đủ, ví dụ phuhuynh@example.com.';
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
          ? `/api/students/${student.id}/guardians`
          : `/api/guardians/${initialGuardian?.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      const payload: Record<string, unknown> = {
        full_name: fullName.trim(),
        relationship: relationship.trim(),
        phone: phone.trim(),
        email: email.trim().toLowerCase() || null,
      };
      if (mode === 'edit') {
        payload.is_active = isActive;
      }

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await readApiResponse<Guardian>(response);
      if (!result.ok) {
        if (result.error.code === 'LAST_GUARDIAN_REQUIRED') {
          setFieldErrors((prev) => ({
            ...prev,
            is_active: result.error.message,
          }));
          setSubmitError(result.error.message);
          return;
        }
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

      onSaved(
        result.data,
        mode === 'create'
          ? `Đã thêm người giám hộ "${result.data.full_name}" (${result.data.relationship}).`
          : `Đã cập nhật thông tin người giám hộ "${result.data.full_name}".`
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
        <span>Về hồ sơ học viên</span>
      </button>

      <div className="glass-content rounded-3xl p-6 sm:p-7">
        <div className="space-y-2">
          <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
            {mode === 'create' ? 'Thêm người giám hộ' : 'Sửa người giám hộ'}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--muted-foreground)]">
            <span className="font-mono font-semibold text-[var(--foreground)]">
              {student.student_code}
            </span>
            <span>·</span>
            <span className="font-semibold text-[var(--foreground)]">
              {student.full_name}
            </span>
            {student.is_minor && (
              <Badge variant="warning">
                Dưới 18 tuổi ({student.age} tuổi)
              </Badge>
            )}
          </div>
        </div>

        {submitError && (
          <AlertBanner
            variant="error"
            title="Chưa lưu được thay đổi"
            message={submitError}
            className="mt-4"
          />
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
          <FormField
            htmlFor="guardian-full-name"
            label="Họ và tên người giám hộ"
            required
            error={fieldErrors.full_name}
          >
            <TextInput
              id="guardian-full-name"
              value={fullName}
              onChange={(event) => {
                setFullName(event.target.value);
                clearFieldError('full_name');
              }}
              placeholder="Ví dụ: Nguyễn Thu Hà"
              maxLength={200}
              hasError={Boolean(fieldErrors.full_name)}
              disabled={submitting}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField
              htmlFor="guardian-relationship"
              label="Quan hệ với học viên"
              required
              hint="Ví dụ: Mẹ, Cha, Cô, Chú, Ông, Bà."
              error={fieldErrors.relationship}
            >
              <TextInput
                id="guardian-relationship"
                list="guardian-relationship-suggestions"
                value={relationship}
                onChange={(event) => {
                  setRelationship(event.target.value);
                  clearFieldError('relationship');
                }}
                placeholder="Ví dụ: Mẹ"
                maxLength={100}
                hasError={Boolean(fieldErrors.relationship)}
                disabled={submitting}
              />
              <datalist id="guardian-relationship-suggestions">
                {RELATIONSHIP_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </FormField>

            <FormField
              htmlFor="guardian-phone"
              label="Số điện thoại"
              required
              hint="Bắt buộc, 9–15 chữ số."
              error={fieldErrors.phone}
            >
              <TextInput
                id="guardian-phone"
                type="tel"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  clearFieldError('phone');
                }}
                placeholder="Ví dụ: 0988111001"
                maxLength={30}
                hasError={Boolean(fieldErrors.phone)}
                disabled={submitting}
              />
            </FormField>
          </div>

          <FormField
            htmlFor="guardian-email"
            label="Email"
            hint="Không bắt buộc."
            error={fieldErrors.email}
          >
            <TextInput
              id="guardian-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearFieldError('email');
              }}
              placeholder="Ví dụ: phuhuynh@example.com"
              maxLength={254}
              hasError={Boolean(fieldErrors.email)}
              disabled={submitting}
            />
          </FormField>

          {mode === 'edit' && (
            <div className="space-y-3">
              <FormField
                htmlFor="guardian-status"
                label="Trạng thái liên hệ"
                error={fieldErrors.is_active}
              >
                <SelectInput
                  id="guardian-status"
                  value={isActive ? 'active' : 'inactive'}
                  onChange={(event) => {
                    setIsActive(event.target.value === 'active');
                    clearFieldError('is_active');
                    if (submitError) {
                      setSubmitError(null);
                    }
                  }}
                  hasError={Boolean(fieldErrors.is_active)}
                  disabled={submitting}
                >
                  <option value="active">Đang liên hệ</option>
                  <option value="inactive">Ngừng hoạt động</option>
                </SelectInput>
              </FormField>

              {isLastActiveGuardianForEnrolledMinor && (
                <AlertBanner
                  variant="warning"
                  title="Người giám hộ duy nhất (BR08)"
                  message="Đây là người giám hộ đang liên hệ duy nhất của học viên dưới 18 tuổi đã đăng ký lớp. Không thể chuyển sang ngừng hoạt động cho tới khi bổ sung người giám hộ khác."
                />
              )}
            </div>
          )}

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
              {submitError ? 'Thử lưu lại' : 'Lưu người giám hộ'}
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
