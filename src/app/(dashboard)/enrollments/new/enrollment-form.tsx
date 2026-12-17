'use client';

import { useMemo, useState, type FormEvent } from 'react';

export const instant = false;

export interface EnrollmentStudentOption {
  id: string;
  studentCode: string;
  fullName: string;
  dateOfBirth: string;
}

export interface EnrollmentClassOption {
  id: string;
  code: string;
  courseName: string;
  startDate: string;
  scheduleText: string | null;
  maxStudents: number;
  enrolledCount: number;
  remainingSeats: number;
  listPrice: number;
}

interface EnrollmentFormProps {
  students: EnrollmentStudentOption[];
  classes: EnrollmentClassOption[];
}

const currency = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

export function EnrollmentForm({ students, classes }: EnrollmentFormProps) {
  const [studentId, setStudentId] = useState('');
  const [classId, setClassId] = useState('');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    enrollmentId: string;
    amountDue: number | null;
  } | null>(null);

  const selectedClass = classes.find((item) => item.id === classId);
  const discount = Number(discountPercent);
  const estimatedAmount = useMemo(() => {
    if (!selectedClass || !Number.isFinite(discount)) return null;
    const normalizedDiscount = Math.round(discount * 100) / 100;
    return Math.round(selectedClass.listPrice * (100 - normalizedDiscount) / 100);
  }, [discount, selectedClass]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!studentId || !classId) {
      setError('Vui lòng chọn học viên và lớp học.');
      return;
    }
    if (!Number.isFinite(discount) || discount < 0 || discount > 50) {
      setError('Mức giảm phải nằm trong khoảng từ 0 đến 50%.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/enrollments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          classId,
          discountPercent: discount,
        }),
      });
      const result = (await response.json()) as {
        data?: { enrollmentId?: string; amountDue?: number | null };
        error?: string;
        message?: string;
      };

      if (!response.ok) {
        throw new Error(result.error ?? 'Không thể đăng ký lớp.');
      }

      if (!result.data?.enrollmentId) {
        throw new Error('Máy chủ không trả về mã đăng ký.');
      }

      setSuccess({
        enrollmentId: result.data.enrollmentId,
        amountDue: result.data.amountDue ?? null,
      });
      setStudentId('');
      setClassId('');
      setDiscountPercent('0');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Đã xảy ra lỗi khi đăng ký.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">Học viên</span>
          <select
            value={studentId}
            onChange={(event) => setStudentId(event.target.value)}
            required
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="">Chọn học viên</option>
            {students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.studentCode} — {student.fullName}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">Lớp đang tuyển sinh</span>
          <select
            value={classId}
            onChange={(event) => setClassId(event.target.value)}
            required
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="">Chọn lớp</option>
            {classes.map((item) => (
              <option key={item.id} value={item.id} disabled={item.remainingSeats <= 0}>
                {item.code} — {item.courseName} (còn {item.remainingSeats} chỗ)
              </option>
            ))}
          </select>
        </label>
      </div>

      {selectedClass && (
        <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
          <div className="flex flex-wrap justify-between gap-2">
            <span>Ngày khai giảng: {selectedClass.startDate}</span>
            <span>Sĩ số: {selectedClass.enrolledCount}/{selectedClass.maxStudents}</span>
          </div>
          {selectedClass.scheduleText && <p className="mt-1">Lịch học: {selectedClass.scheduleText}</p>}
          <p className="mt-2">Học phí niêm yết: {currency.format(selectedClass.listPrice)}</p>
        </div>
      )}

      <label className="block max-w-xs space-y-1.5">
        <span className="text-sm font-medium text-slate-700">Mức giảm (%)</span>
        <input
          type="number"
          min="0"
          max="50"
          step="0.01"
          value={discountPercent}
          onChange={(event) => setDiscountPercent(event.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
        />
      </label>

      {estimatedAmount !== null && (
        <p className="text-sm font-semibold text-slate-900">
          Số phải thu dự kiến: {currency.format(estimatedAmount)}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {success && (
        <div role="status" className="rounded-lg bg-green-50 px-3 py-3 text-sm text-green-800">
          <p className="font-semibold">Đăng ký lớp thành công.</p>
          <p className="mt-1 break-all">Mã đăng ký: {success.enrollmentId}</p>
          {success.amountDue !== null && (
            <p className="mt-1">Số phải thu: {currency.format(success.amountDue)}</p>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting || students.length === 0 || classes.every((item) => item.remainingSeats <= 0)}
        className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSubmitting ? 'Đang xử lý…' : 'Xác nhận đăng ký'}
      </button>
    </form>
  );
}
