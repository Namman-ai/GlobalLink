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
  TextareaInput,
} from '@/components/ui';
import type { CourseListItem, ProgramListItem } from '@/services/catalog.service';
import {
  formatIntegerDots,
  formatVnd,
  parseIntegerInput,
  readApiResponse,
} from './format';

export interface CourseFormProps {
  mode: 'create' | 'edit';
  programs: readonly ProgramListItem[];
  initialCourse?: CourseListItem | null;
  defaultProgramId?: string;
  onCancel: () => void;
  onSaved: (course: CourseListItem, message: string, priceChanged: boolean) => void;
}

export function CourseForm({
  mode,
  programs,
  initialCourse,
  defaultProgramId = '',
  onCancel,
  onSaved,
}: CourseFormProps) {
  const initProgramId = initialCourse?.program_id ?? defaultProgramId;
  const initCode = initialCourse?.code ?? '';
  const initName = initialCourse?.name ?? '';
  const initDescription = initialCourse?.description ?? '';
  const initLevel = initialCourse?.level ?? '';
  const initDuration =
    initialCourse?.duration_weeks !== undefined
      ? String(initialCourse.duration_weeks)
      : '';
  const initPrice =
    initialCourse?.list_price !== undefined
      ? formatIntegerDots(initialCourse.list_price)
      : '';

  const [programId, setProgramId] = useState(initProgramId);
  const [code, setCode] = useState(initCode);
  const [name, setName] = useState(initName);
  const [description, setDescription] = useState(initDescription);
  const [level, setLevel] = useState(initLevel);
  const [durationInput, setDurationInput] = useState(initDuration);
  const [priceInput, setPriceInput] = useState(initPrice);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [confirmPriceOpen, setConfirmPriceOpen] = useState(false);

  const isDirty =
    programId !== initProgramId ||
    code !== initCode ||
    name !== initName ||
    description !== initDescription ||
    level !== initLevel ||
    durationInput !== initDuration ||
    priceInput !== initPrice;

  const parsedPreviewPrice = parseIntegerInput(priceInput);
  const selectedProgram = programs.find((p) => p.id === programId);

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

  function validateClient(): {
    ok: boolean;
    durationWeeks?: number;
    listPrice?: number;
  } {
    const errors: Record<string, string> = {};

    if (!programId) {
      errors.program_id = 'Chọn chương trình cho khóa học này.';
    }

    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode) {
      errors.code = 'Vui lòng nhập mã khóa học.';
    } else if (!/^[A-Z0-9._-]+$/.test(normalizedCode)) {
      errors.code =
        'Mã khóa học chỉ gồm chữ cái không dấu, số và ký tự . _ -';
    }

    if (!name.trim()) {
      errors.name = 'Vui lòng nhập tên khóa học.';
    }

    if (!level.trim()) {
      errors.level = 'Vui lòng nhập trình độ khóa học.';
    }

    const durationWeeks = parseIntegerInput(durationInput);
    if (durationWeeks === null || durationWeeks < 1 || durationWeeks > 520) {
      errors.duration_weeks = 'Thời lượng phải là số nguyên từ 1 đến 520 tuần.';
    }

    const listPrice = parseIntegerInput(priceInput);
    if (listPrice === null) {
      errors.list_price = 'Vui lòng nhập học phí hợp lệ (số nguyên).';
    } else if (listPrice < 0) {
      errors.list_price = 'Học phí không được âm.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return { ok: false };
    }

    return {
      ok: true,
      durationWeeks: durationWeeks!,
      listPrice: listPrice!,
    };
  }

  async function persistCourse(durationWeeks: number, listPrice: number) {
    setSubmitting(true);
    setSubmitError(null);

    try {
      const endpoint =
        mode === 'create'
          ? '/api/courses'
          : `/api/courses/${initialCourse?.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          program_id: programId,
          code: code.trim().toUpperCase(),
          name: name.trim(),
          description: description.trim() || null,
          level: level.trim(),
          duration_weeks: durationWeeks,
          list_price: listPrice,
        }),
      });

      const result = await readApiResponse<CourseListItem>(response);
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

      const priceChanged =
        mode === 'edit' &&
        initialCourse !== undefined &&
        initialCourse !== null &&
        listPrice !== initialCourse.list_price;

      const message =
        mode === 'create'
          ? `Đã tạo khóa học "${result.data.name}".`
          : priceChanged
            ? 'Mức học phí mới áp dụng cho các đăng ký tiếp theo. Các đăng ký trước đó giữ nguyên số phải thu.'
            : `Đã cập nhật thông tin khóa học "${result.data.name}".`;

      onSaved(result.data, message, priceChanged);
    } catch {
      setSubmitError(
        'Dữ liệu đã nhập vẫn được giữ. Kiểm tra kết nối rồi thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);

    const validation = validateClient();
    if (
      !validation.ok ||
      validation.durationWeeks === undefined ||
      validation.listPrice === undefined
    ) {
      return;
    }

    if (
      mode === 'edit' &&
      initialCourse &&
      validation.listPrice !== initialCourse.list_price
    ) {
      setConfirmPriceOpen(true);
      return;
    }

    await persistCourse(validation.durationWeeks, validation.listPrice);
  }

  async function handleConfirmPriceChange() {
    const durationWeeks = parseIntegerInput(durationInput);
    const listPrice = parseIntegerInput(priceInput);
    setConfirmPriceOpen(false);
    if (durationWeeks === null || listPrice === null) {
      return;
    }
    await persistCourse(durationWeeks, listPrice);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <button
        type="button"
        onClick={requestLeave}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Về danh sách khóa học</span>
      </button>

      <div className="glass-content rounded-3xl p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
              {mode === 'create' ? 'Thêm khóa học' : 'Sửa khóa học'}
            </h2>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Quản lý thông tin học vụ, thời lượng và học phí niêm yết của khóa học.
            </p>
          </div>
          {initialCourse && (
            <Badge variant={initialCourse.is_active ? 'success' : 'neutral'}>
              {initialCourse.is_active ? 'Đang hoạt động' : 'Ngừng hoạt động'}
            </Badge>
          )}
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
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField
              htmlFor="course-program"
              label="Chương trình"
              required
              error={fieldErrors.program_id}
            >
              <SelectInput
                id="course-program"
                value={programId}
                onChange={(event) => {
                  setProgramId(event.target.value);
                  clearFieldError('program_id');
                }}
                hasError={Boolean(fieldErrors.program_id)}
                disabled={submitting}
              >
                <option value="">Chọn một chương trình</option>
                {programs.map((program) => (
                  <option key={program.id} value={program.id}>
                    {program.name}
                    {program.is_active ? '' : ' (Ngừng hoạt động)'}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              htmlFor="course-code"
              label="Mã khóa học"
              required
              hint="Tự động chuẩn hóa chữ in hoa (ví dụ: IELTS-FND)."
              error={fieldErrors.code}
            >
              <TextInput
                id="course-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  clearFieldError('code');
                }}
                placeholder="IELTS-ADV"
                maxLength={50}
                hasError={Boolean(fieldErrors.code)}
                disabled={submitting}
              />
            </FormField>
          </div>

          <FormField
            htmlFor="course-name"
            label="Tên khóa học"
            required
            error={fieldErrors.name}
          >
            <TextInput
              id="course-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                clearFieldError('name');
              }}
              placeholder="Ví dụ: IELTS Intensive 6.5+"
              maxLength={200}
              hasError={Boolean(fieldErrors.name)}
              disabled={submitting}
            />
          </FormField>

          <FormField
            htmlFor="course-description"
            label="Mô tả"
            hint="Không bắt buộc. Hiển thị trên trang tư vấn nếu khóa học đang hoạt động."
            error={fieldErrors.description}
          >
            <TextareaInput
              id="course-description"
              rows={3}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                clearFieldError('description');
              }}
              placeholder="Luyện đề, phân tích lỗi và nâng cao kỹ năng viết, nói..."
              maxLength={2000}
              hasError={Boolean(fieldErrors.description)}
              disabled={submitting}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormField
              htmlFor="course-level"
              label="Trình độ"
              required
              error={fieldErrors.level}
            >
              <TextInput
                id="course-level"
                value={level}
                onChange={(event) => {
                  setLevel(event.target.value);
                  clearFieldError('level');
                }}
                placeholder="Ví dụ: Foundation, Intermediate..."
                maxLength={100}
                hasError={Boolean(fieldErrors.level)}
                disabled={submitting}
              />
            </FormField>

            <FormField
              htmlFor="course-duration"
              label="Thời lượng (tuần)"
              required
              error={fieldErrors.duration_weeks}
            >
              <TextInput
                id="course-duration"
                inputMode="numeric"
                value={durationInput}
                onChange={(event) => {
                  setDurationInput(event.target.value);
                  clearFieldError('duration_weeks');
                }}
                placeholder="12"
                hasError={Boolean(fieldErrors.duration_weeks)}
                disabled={submitting}
              />
            </FormField>
          </div>

          <FormField
            htmlFor="course-price"
            label="Học phí niêm yết (đ)"
            required
            hint={
              mode === 'edit'
                ? 'Đăng ký đã lập vẫn giữ nguyên học phí tại thời điểm đăng ký (BR09).'
                : parsedPreviewPrice !== null && parsedPreviewPrice >= 0
                  ? `Hiển thị: ${formatVnd(parsedPreviewPrice)}`
                  : 'Nhập số tiền nguyên tính theo VNĐ (ví dụ: 6000000).'
            }
            error={fieldErrors.list_price}
          >
            <TextInput
              id="course-price"
              inputMode="numeric"
              value={priceInput}
              onChange={(event) => {
                setPriceInput(event.target.value);
                clearFieldError('list_price');
              }}
              placeholder="6.000.000"
              hasError={Boolean(fieldErrors.list_price)}
              disabled={submitting}
            />
          </FormField>

          <div className="glass-decorative flex items-center justify-between rounded-2xl px-4 py-3 text-sm">
            <span className="text-[var(--muted-foreground)]">Trạng thái khóa học</span>
            <Badge
              variant={
                initialCourse
                  ? initialCourse.is_active
                    ? 'success'
                    : 'neutral'
                  : 'success'
              }
            >
              {initialCourse
                ? initialCourse.is_active
                  ? 'Đang hoạt động'
                  : 'Ngừng hoạt động'
                : 'Đang hoạt động'}
            </Badge>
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
                  ? 'Tạo khóa học'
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

      <ConfirmDialog
        open={confirmPriceOpen}
        title="Xác nhận đổi học phí"
        description={`${name.trim() || initialCourse?.name || ''}${
          selectedProgram ? ` · ${selectedProgram.name}` : ''
        }`}
        details={
          initialCourse && parsedPreviewPrice !== null
            ? [
                {
                  label: 'Giá hiện tại',
                  value: formatVnd(initialCourse.list_price),
                },
                {
                  label: 'Giá mới',
                  value: formatVnd(parsedPreviewPrice),
                },
              ]
            : undefined
        }
        warningText="Chỉ áp dụng cho đăng ký mới. Học phí và số phải thu của các đăng ký trước đó vẫn giữ nguyên (BR09)."
        confirmLabel="Xác nhận đổi học phí"
        cancelLabel="Quay lại"
        loading={submitting}
        onConfirm={handleConfirmPriceChange}
        onCancel={() => setConfirmPriceOpen(false)}
      />
    </div>
  );
}
