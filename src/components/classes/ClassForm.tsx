'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  AlertBanner,
  Button,
  ConfirmDialog,
  FormField,
  LoadingState,
  SelectInput,
  TextInput,
} from '@/components/ui';
import type { ClassDetail } from '@/services/classes.service';
import type { CourseListItem } from '@/services/catalog.service';
import type { TeacherListItem } from '@/services/teachers.service';
import type { PaginatedResult } from '@/types/api';
import { formatVnd, readApiResponse } from './format';

export interface ClassFormProps {
  mode: 'create' | 'edit';
  initialClass?: ClassDetail | null;
  onCancel: () => void;
  onSaved: (savedClass: ClassDetail, message: string) => void;
}

interface CourseOption {
  id: string;
  code: string;
  name: string;
  listPrice: number;
  isActive: boolean;
}

interface TeacherOption {
  id: string;
  fullName: string;
  expertise: string | null;
  isActive: boolean;
}

const CLASS_CODE_REGEX = /^[A-Z0-9._-]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function ClassForm({
  mode,
  initialClass,
  onCancel,
  onSaved,
}: ClassFormProps) {
  const initialCode = initialClass?.code ?? '';
  const initialCourseId = initialClass?.course_id ?? '';
  const initialTeacherId = initialClass?.teacher_id ?? '';
  const initialStartDate = initialClass?.start_date ?? '';
  const initialMaxStudents = initialClass
    ? String(initialClass.max_students)
    : '15';
  const initialScheduleText = initialClass?.schedule_text ?? '';

  const [code, setCode] = useState(initialCode);
  const [courseId, setCourseId] = useState(initialCourseId);
  const [teacherId, setTeacherId] = useState(initialTeacherId);
  const [startDate, setStartDate] = useState(initialStartDate);
  const [maxStudents, setMaxStudents] = useState(initialMaxStudents);
  const [scheduleText, setScheduleText] = useState(initialScheduleText);

  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [reloadOptionsTick, setReloadOptionsTick] = useState(0);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const requiresTeacher =
    mode === 'edit' &&
    initialClass !== null &&
    initialClass !== undefined &&
    (initialClass.status === 'enrolling' ||
      initialClass.status === 'in_progress' ||
      initialClass.status === 'completed');

  const courseLocked =
    mode === 'edit' &&
    initialClass !== null &&
    initialClass !== undefined &&
    (initialClass.status !== 'preparing' || initialClass.enrolled_count > 0);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(async () => {
        if (!active) {
          return;
        }
        setOptionsLoading(true);
        setOptionsError(null);

        const [coursesRes, teachersRes] = await Promise.all([
          fetch('/api/courses?is_active=true&page=1&pageSize=100'),
          fetch('/api/teachers?is_active=true&page=1&pageSize=100'),
        ]);

        const [coursesResult, teachersResult] = await Promise.all([
          readApiResponse<PaginatedResult<CourseListItem>>(coursesRes),
          readApiResponse<PaginatedResult<TeacherListItem>>(teachersRes),
        ]);

        if (!active) {
          return;
        }

        if (!coursesResult.ok) {
          setOptionsError(coursesResult.error.message);
          return;
        }
        if (!teachersResult.ok) {
          setOptionsError(teachersResult.error.message);
          return;
        }

        setCourses(
          coursesResult.data.items.map((item) => ({
            id: item.id,
            code: item.code,
            name: item.name,
            listPrice: item.list_price,
            isActive: item.is_active,
          }))
        );
        setTeachers(
          teachersResult.data.items.map((item) => ({
            id: item.id,
            fullName: item.full_name,
            expertise: item.expertise,
            isActive: item.is_active,
          }))
        );
      })
      .catch(() => {
        if (active) {
          setOptionsError(
            'Không thể tải danh sách khóa học và giáo viên. Vui lòng thử lại.'
          );
        }
      })
      .finally(() => {
        if (active) {
          setOptionsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [reloadOptionsTick]);

  const courseOptions = useMemo(() => {
    if (
      mode === 'edit' &&
      initialClass &&
      !courses.some((item) => item.id === initialClass.course_id)
    ) {
      return [
        {
          id: initialClass.course_id,
          code: initialClass.course_code,
          name: initialClass.course_name,
          listPrice: initialClass.course_list_price,
          isActive: initialClass.course_is_active,
        },
        ...courses,
      ];
    }
    return courses;
  }, [courses, initialClass, mode]);

  const teacherOptions = useMemo(() => {
    if (
      mode === 'edit' &&
      initialClass?.teacher_id &&
      !teachers.some((item) => item.id === initialClass.teacher_id)
    ) {
      return [
        {
          id: initialClass.teacher_id,
          fullName: initialClass.teacher_name ?? 'Giáo viên hiện tại',
          expertise: initialClass.teacher_expertise,
          isActive: initialClass.teacher_is_active ?? false,
        },
        ...teachers,
      ];
    }
    return teachers;
  }, [teachers, initialClass, mode]);

  const isDirty =
    code !== initialCode ||
    courseId !== initialCourseId ||
    teacherId !== initialTeacherId ||
    startDate !== initialStartDate ||
    maxStudents !== initialMaxStudents ||
    scheduleText !== initialScheduleText;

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

    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode) {
      errors.code = 'Vui lòng nhập mã lớp học.';
    } else if (normalizedCode.length > 50) {
      errors.code = 'Mã lớp học không được vượt quá 50 ký tự.';
    } else if (!CLASS_CODE_REGEX.test(normalizedCode)) {
      errors.code = 'Mã lớp chỉ gồm chữ cái không dấu, số và ký tự . _ -';
    }

    if (!courseId) {
      errors.course_id = 'Vui lòng chọn khóa học.';
    }

    if (requiresTeacher && !teacherId) {
      errors.teacher_id =
        'Lớp đang tuyển sinh hoặc đang học bắt buộc phải có giáo viên phụ trách.';
    }

    const trimmedDate = startDate.trim();
    if (!trimmedDate || !ISO_DATE_REGEX.test(trimmedDate)) {
      errors.start_date = 'Vui lòng chọn ngày khai giảng hợp lệ.';
    }

    const cleanedMax = maxStudents.trim();
    if (!/^\d+$/.test(cleanedMax)) {
      errors.max_students = 'Sĩ số tối đa phải là số nguyên dương.';
    } else {
      const parsedMax = Number(cleanedMax);
      if (parsedMax < 1 || parsedMax > 500) {
        errors.max_students = 'Sĩ số tối đa phải từ 1 đến 500 học viên.';
      } else if (
        mode === 'edit' &&
        initialClass &&
        parsedMax < initialClass.enrolled_count
      ) {
        errors.max_students = `Sĩ số tối đa không thể nhỏ hơn số học viên đã đăng ký (${initialClass.enrolled_count}).`;
      }
    }

    if (scheduleText.trim().length > 500) {
      errors.schedule_text = 'Lịch học không được vượt quá 500 ký tự.';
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
          ? '/api/classes'
          : `/api/classes/${initialClass?.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      const payload: Record<string, unknown> = {
        code: code.trim().toUpperCase(),
        teacher_id: teacherId || null,
        start_date: startDate.trim(),
        max_students: Number(maxStudents.trim()),
        schedule_text: scheduleText.trim() || null,
      };
      if (!courseLocked) {
        payload.course_id = courseId;
      }

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await readApiResponse<ClassDetail>(response);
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
          ? `Đã mở lớp "${result.data.code}" ở trạng thái Chuẩn bị.`
          : `Đã cập nhật thông tin lớp "${result.data.code}".`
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
        <span>Về danh sách lớp học</span>
      </button>

      <div className="glass-content rounded-3xl p-6 sm:p-7">
        <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
          {mode === 'create' ? 'Tạo lớp học mới' : 'Cập nhật lớp học'}
        </h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          {mode === 'create'
            ? 'Lớp mới tạo sẽ mặc định ở trạng thái Chuẩn bị (BR04). Bạn có thể gán giáo viên ngay hoặc bổ sung trước khi mở tuyển sinh.'
            : 'Cập nhật thông tin lớp học, gán giáo viên phụ trách hoặc điều chỉnh sĩ số tối đa.'}
        </p>

        {optionsLoading && (
          <LoadingState
            label="Đang tải danh sách khóa học và giáo viên..."
            className="mt-5"
          />
        )}

        {!optionsLoading && optionsError && (
          <AlertBanner
            variant="error"
            title="Không thể tải dữ liệu biểu mẫu"
            message={optionsError}
            onRetry={() => setReloadOptionsTick((t) => t + 1)}
            className="mt-5"
          />
        )}

        {submitError && (
          <AlertBanner
            variant="error"
            title="Chưa lưu được thay đổi"
            message={submitError}
            className="mt-4"
          />
        )}

        {!optionsLoading && !optionsError && (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <FormField
                htmlFor="class-code"
                label="Mã lớp"
                required
                hint="Ví dụ: IELTS-FND-K02. Tự động viết hoa."
                error={fieldErrors.code}
              >
                <TextInput
                  id="class-code"
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value.toUpperCase());
                    if (fieldErrors.code) {
                      setFieldErrors((prev) => ({ ...prev, code: '' }));
                    }
                  }}
                  placeholder="Ví dụ: IELTS-FND-K02"
                  maxLength={50}
                  hasError={Boolean(fieldErrors.code)}
                  disabled={submitting}
                />
              </FormField>

              <FormField
                htmlFor="class-course"
                label="Khóa học"
                required
                hint={
                  courseLocked
                    ? 'Không thể đổi khóa học sau khi lớp đã chuyển trạng thái hoặc có đăng ký.'
                    : 'Chỉ hiển thị các khóa học đang hoạt động.'
                }
                error={fieldErrors.course_id}
              >
                <SelectInput
                  id="class-course"
                  value={courseId}
                  onChange={(event) => {
                    setCourseId(event.target.value);
                    if (fieldErrors.course_id) {
                      setFieldErrors((prev) => ({ ...prev, course_id: '' }));
                    }
                  }}
                  hasError={Boolean(fieldErrors.course_id)}
                  disabled={submitting || courseLocked}
                >
                  <option value="">-- Chọn khóa học --</option>
                  {courseOptions.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.code} · {course.name} ({formatVnd(course.listPrice)}
                      ){course.isActive ? '' : ' [Ngừng hoạt động]'}
                    </option>
                  ))}
                </SelectInput>
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <FormField
                htmlFor="class-teacher"
                label="Giáo viên phụ trách"
                required={requiresTeacher}
                hint={
                  requiresTeacher
                    ? 'Lớp đã mở tuyển sinh/đang học bắt buộc phải có giáo viên.'
                    : 'Có thể để trống ở giai đoạn Chuẩn bị; bắt buộc trước khi mở tuyển sinh.'
                }
                error={fieldErrors.teacher_id}
              >
                <SelectInput
                  id="class-teacher"
                  value={teacherId}
                  onChange={(event) => {
                    setTeacherId(event.target.value);
                    if (fieldErrors.teacher_id) {
                      setFieldErrors((prev) => ({ ...prev, teacher_id: '' }));
                    }
                  }}
                  hasError={Boolean(fieldErrors.teacher_id)}
                  disabled={submitting}
                >
                  <option value="">Chưa phân công giáo viên</option>
                  {teacherOptions.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.fullName}
                      {teacher.expertise ? ` — ${teacher.expertise}` : ''}
                      {teacher.isActive ? '' : ' [Đã nghỉ]'}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField
                htmlFor="class-start-date"
                label="Ngày khai giảng"
                required
                error={fieldErrors.start_date}
              >
                <TextInput
                  id="class-start-date"
                  type="date"
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    if (fieldErrors.start_date) {
                      setFieldErrors((prev) => ({ ...prev, start_date: '' }));
                    }
                  }}
                  hasError={Boolean(fieldErrors.start_date)}
                  disabled={submitting}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <FormField
                htmlFor="class-max-students"
                label="Sĩ số tối đa"
                required
                hint={
                  mode === 'edit' && initialClass && initialClass.enrolled_count > 0
                    ? `Hiện đã có ${initialClass.enrolled_count} học viên đăng ký.`
                    : 'Số học viên tối đa từ 1 đến 500.'
                }
                error={fieldErrors.max_students}
              >
                <TextInput
                  id="class-max-students"
                  type="number"
                  min={
                    mode === 'edit' && initialClass
                      ? Math.max(1, initialClass.enrolled_count)
                      : 1
                  }
                  max={500}
                  value={maxStudents}
                  onChange={(event) => {
                    setMaxStudents(event.target.value);
                    if (fieldErrors.max_students) {
                      setFieldErrors((prev) => ({ ...prev, max_students: '' }));
                    }
                  }}
                  hasError={Boolean(fieldErrors.max_students)}
                  disabled={submitting}
                />
              </FormField>

              <FormField
                htmlFor="class-schedule-text"
                label="Lịch học"
                hint="Không bắt buộc, ví dụ: Thứ 2 - Thứ 4 - Thứ 6 (18:30 - 20:00)."
                error={fieldErrors.schedule_text}
              >
                <TextInput
                  id="class-schedule-text"
                  value={scheduleText}
                  onChange={(event) => {
                    setScheduleText(event.target.value);
                    if (fieldErrors.schedule_text) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        schedule_text: '',
                      }));
                    }
                  }}
                  placeholder="Ví dụ: T2, T4 · 18:30 - 20:00"
                  maxLength={500}
                  hasError={Boolean(fieldErrors.schedule_text)}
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
                    ? 'Tạo lớp học'
                    : 'Lưu thay đổi'}
              </Button>
            </div>
          </form>
        )}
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
