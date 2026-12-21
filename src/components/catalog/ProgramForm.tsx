'use client';

import { useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  FormField,
  TextInput,
  TextareaInput,
} from '@/components/ui';
import type { Program } from '@/types/database';
import { readApiResponse } from './format';

export interface ProgramFormProps {
  mode: 'create' | 'edit';
  initialProgram?: Program | null;
  onCancel: () => void;
  onSaved: (program: Program, message: string) => void;
}

export function ProgramForm({
  mode,
  initialProgram,
  onCancel,
  onSaved,
}: ProgramFormProps) {
  const initialName = initialProgram?.name ?? '';
  const initialDescription = initialProgram?.description ?? '';

  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const isDirty =
    name !== initialName || description !== initialDescription;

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
    const trimmedName = name.trim();
    if (!trimmedName) {
      errors.name = 'Vui lòng nhập tên chương trình.';
    } else if (trimmedName.length > 200) {
      errors.name = 'Tên chương trình không được vượt quá 200 ký tự.';
    }

    if (description.trim().length > 2000) {
      errors.description = 'Mô tả không được vượt quá 2000 ký tự.';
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
          ? '/api/programs'
          : `/api/programs/${initialProgram?.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
        }),
      });

      const result = await readApiResponse<Program>(response);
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
          ? `Đã tạo chương trình "${result.data.name}".`
          : `Đã cập nhật chương trình "${result.data.name}".`
      );
    } catch {
      setSubmitError(
        'Dữ liệu đã nhập vẫn được giữ. Kiểm tra kết nối rồi thử lại.'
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
        <span>Về danh sách chương trình</span>
      </button>

      <div className="glass-content rounded-3xl p-6 sm:p-7">
        <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
          {mode === 'create' ? 'Thêm chương trình' : 'Sửa chương trình'}
        </h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Chương trình đào tạo dùng để phân nhóm các khóa học tại trung tâm.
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
            htmlFor="program-name"
            label="Tên chương trình"
            required
            error={fieldErrors.name}
          >
            <TextInput
              id="program-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (fieldErrors.name) {
                  setFieldErrors((prev) => ({ ...prev, name: '' }));
                }
              }}
              placeholder="Ví dụ: Luyện thi IELTS"
              maxLength={200}
              hasError={Boolean(fieldErrors.name)}
              disabled={submitting}
            />
          </FormField>

          <FormField
            htmlFor="program-description"
            label="Mô tả"
            hint="Không bắt buộc, tối đa 2.000 ký tự."
            error={fieldErrors.description}
          >
            <TextareaInput
              id="program-description"
              rows={4}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                if (fieldErrors.description) {
                  setFieldErrors((prev) => ({ ...prev, description: '' }));
                }
              }}
              placeholder="Mô tả mục tiêu, đối tượng hoặc định hướng đào tạo..."
              maxLength={2000}
              hasError={Boolean(fieldErrors.description)}
              disabled={submitting}
            />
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
                  ? 'Tạo chương trình'
                  : 'Lưu thay đổi'}
            </Button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={confirmLeaveOpen}
        title="Rời biểu mẫu chưa lưu?"
        description="Các thay đổi bạn vừa nhập chưa được lưu. Nếu rời đi ngay bây giờ, nội dung đã nhập sẽ bị mất."
        confirmLabel="Rời biểu mẫu"
        cancelLabel="Tiếp tục chỉnh sửa"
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
