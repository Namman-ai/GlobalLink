'use client';

import { useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  FormField,
  SelectInput,
  TextInput,
} from '@/components/ui';
import type { Teacher } from '@/types/database';
import { readApiResponse } from './format';

export interface TeacherFormProps {
  mode: 'create' | 'edit';
  initialTeacher?: Teacher | null;
  onCancel: () => void;
  onSaved: (teacher: Teacher, message: string) => void;
}

type WorkStatusValue = 'active' | 'inactive';

const PHONE_CHAR_REGEX = /^[0-9+\-.\s()]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function TeacherForm({
  mode,
  initialTeacher,
  onCancel,
  onSaved,
}: TeacherFormProps) {
  const initialFullName = initialTeacher?.full_name ?? '';
  const initialExpertise = initialTeacher?.expertise ?? '';
  const initialPhone = initialTeacher?.phone ?? '';
  const initialEmail = initialTeacher?.email ?? '';
  const initialStatusValue: WorkStatusValue =
    initialTeacher && !initialTeacher.is_active ? 'inactive' : 'active';

  const [fullName, setFullName] = useState(initialFullName);
  const [expertise, setExpertise] = useState(initialExpertise);
  const [phone, setPhone] = useState(initialPhone);
  const [email, setEmail] = useState(initialEmail);
  const [statusValue, setStatusValue] =
    useState<WorkStatusValue>(initialStatusValue);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const isDirty =
    fullName !== initialFullName ||
    expertise !== initialExpertise ||
    phone !== initialPhone ||
    email !== initialEmail ||
    statusValue !== initialStatusValue;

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
      errors.full_name = 'Vui lòng nhập họ và tên giáo viên.';
    } else if (trimmedName.length > 200) {
      errors.full_name = 'Họ và tên giáo viên không được vượt quá 200 ký tự.';
    }

    const trimmedExpertise = expertise.trim();
    if (trimmedExpertise.length > 500) {
      errors.expertise = 'Chuyên môn giảng dạy không được vượt quá 500 ký tự.';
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
          'Nhập địa chỉ email đầy đủ, ví dụ ngoclan@example.com.';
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
          ? '/api/teachers'
          : `/api/teachers/${initialTeacher?.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          expertise: expertise.trim() || null,
          phone: phone.trim() || null,
          email: email.trim().toLowerCase() || null,
          is_active: statusValue === 'active',
        }),
      });

      const result = await readApiResponse<Teacher>(response);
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

      onSaved(
        result.data,
        mode === 'create'
          ? `Đã thêm giáo viên "${result.data.full_name}".`
          : `Đã cập nhật thông tin giáo viên "${result.data.full_name}".`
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
        <span>Về danh sách giáo viên</span>
      </button>

      <div className="glass-content rounded-3xl p-6 sm:p-7">
        <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
          {mode === 'create' ? 'Thêm giáo viên' : 'Sửa thông tin giáo viên'}
        </h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Giáo viên là dữ liệu danh mục phục vụ phân công lớp học, không có tài khoản đăng nhập hệ thống.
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
          <FormField
            htmlFor="teacher-full-name"
            label="Họ và tên"
            required
            error={fieldErrors.full_name}
          >
            <TextInput
              id="teacher-full-name"
              value={fullName}
              onChange={(event) => {
                setFullName(event.target.value);
                if (fieldErrors.full_name) {
                  setFieldErrors((prev) => ({ ...prev, full_name: '' }));
                }
              }}
              placeholder="Ví dụ: Đỗ Ngọc Lan"
              maxLength={200}
              hasError={Boolean(fieldErrors.full_name)}
              disabled={submitting}
            />
          </FormField>

          <FormField
            htmlFor="teacher-expertise"
            label="Chuyên môn giảng dạy"
            hint="Không bắt buộc, ví dụ: IELTS Academic 8.5, Giao tiếp & Phát âm."
            error={fieldErrors.expertise}
          >
            <TextInput
              id="teacher-expertise"
              value={expertise}
              onChange={(event) => {
                setExpertise(event.target.value);
                if (fieldErrors.expertise) {
                  setFieldErrors((prev) => ({ ...prev, expertise: '' }));
                }
              }}
              placeholder="Ví dụ: IELTS Academic 8.5"
              maxLength={500}
              hasError={Boolean(fieldErrors.expertise)}
              disabled={submitting}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField
              htmlFor="teacher-phone"
              label="Số điện thoại"
              hint="Không bắt buộc, 9–15 chữ số."
              error={fieldErrors.phone}
            >
              <TextInput
                id="teacher-phone"
                type="tel"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  if (fieldErrors.phone) {
                    setFieldErrors((prev) => ({ ...prev, phone: '' }));
                  }
                }}
                placeholder="Ví dụ: 0901112207"
                maxLength={30}
                hasError={Boolean(fieldErrors.phone)}
                disabled={submitting}
              />
            </FormField>

            <FormField
              htmlFor="teacher-email"
              label="Email"
              hint="Không bắt buộc."
              error={fieldErrors.email}
            >
              <TextInput
                id="teacher-email"
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: '' }));
                  }
                }}
                placeholder="Ví dụ: ngoclan@example.com"
                maxLength={254}
                hasError={Boolean(fieldErrors.email)}
                disabled={submitting}
              />
            </FormField>
          </div>

          <FormField
            htmlFor="teacher-status"
            label="Trạng thái làm việc"
            error={fieldErrors.is_active}
          >
            <SelectInput
              id="teacher-status"
              value={statusValue}
              onChange={(event) => {
                setStatusValue(event.target.value as WorkStatusValue);
                if (fieldErrors.is_active) {
                  setFieldErrors((prev) => ({ ...prev, is_active: '' }));
                }
              }}
              hasError={Boolean(fieldErrors.is_active)}
              disabled={submitting}
            >
              <option value="active">Đang làm việc</option>
              <option value="inactive">Đã nghỉ</option>
            </SelectInput>
          </FormField>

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
                  ? 'Thêm giáo viên'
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
