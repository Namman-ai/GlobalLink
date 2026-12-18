'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowRight, BookOpenCheck, Pencil, ShieldAlert } from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  EmptyState,
  LoadingState,
} from '@/components/ui';
import type { StudentDetail } from '@/services/students.service';
import type { CashierStudent } from '@/types/database';
import {
  CLASS_STATUS_BADGE_VARIANTS,
  CLASS_STATUS_LABELS,
  formatDateVi,
  formatVnd,
  isStudentDetail,
} from './format';

export interface StudentDetailViewProps {
  student: StudentDetail | CashierStudent | null;
  loading: boolean;
  error: string | null;
  successMessage: string | null;
  canWrite: boolean;
  isCashier: boolean;
  onBack: () => void;
  onRetry: () => void;
  onEdit: () => void;
  onDismissSuccess: () => void;
}

export function StudentDetailView({
  student,
  loading,
  error,
  successMessage,
  canWrite,
  isCashier,
  onBack,
  onRetry,
  onEdit,
  onDismissSuccess,
}: StudentDetailViewProps) {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Về danh sách học viên</span>
      </button>

      {loading && <LoadingState label="Đang tải hồ sơ học viên..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải hồ sơ học viên"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && student && (isCashier || !isStudentDetail(student)) && (
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">{student.student_code}</Badge>
              <Badge variant="neutral">Phạm vi Thu ngân</Badge>
            </div>
            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
              {student.full_name}
            </h2>
          </div>

          <AlertBanner
            variant="info"
            title="Thông tin tra cứu giới hạn (NFR03)"
            message="Vai trò Thu ngân chỉ xem mã học viên, họ và tên và số điện thoại liên hệ phục vụ lập phiếu thu và tra cứu công nợ."
          />

          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4">
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Mã học viên</dt>
              <dd className="font-mono text-sm font-semibold text-slate-900">
                {student.student_code}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Họ và tên</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {student.full_name}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Số điện thoại</dt>
              <dd className="font-mono text-sm font-semibold text-slate-900">
                {student.phone?.trim() || 'Chưa cập nhật'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
            <Link
              href="/balances"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <span>Tra cứu công nợ</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/payments/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
            >
              <span>Lập phiếu thu</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {!loading && !error && student && !isCashier && isStudentDetail(student) && (
        <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{student.student_code}</Badge>
                <Badge variant={student.is_minor ? 'warning' : 'neutral'}>
                  {student.is_minor
                    ? `Dưới 18 tuổi (${student.age} tuổi)`
                    : `Từ 18 tuổi (${student.age} tuổi)`}
                </Badge>
                {student.needs_guardian && (
                  <Badge variant="danger">Thiếu người giám hộ</Badge>
                )}
              </div>
              <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {student.full_name}
              </h2>
            </div>

            {canWrite && (
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Link
                  href="/enrollments/new"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                >
                  <BookOpenCheck className="h-4 w-4" />
                  <span>Đăng ký lớp</span>
                </Link>
                <Button variant="secondary" onClick={onEdit}>
                  <Pencil className="h-4 w-4" />
                  <span>Chỉnh sửa hồ sơ</span>
                </Button>
              </div>
            )}
          </div>

          {successMessage && (
            <AlertBanner
              variant="success"
              title="Lưu hồ sơ thành công"
              message={successMessage}
              onDismiss={onDismissSuccess}
            />
          )}

          {student.needs_guardian && (
            <AlertBanner
              variant="warning"
              title="Cần bổ sung người giám hộ (BR08)"
              message="Học viên dưới 18 tuổi và chưa có người giám hộ đang hoạt động. Không thể hoàn tất đăng ký lớp mới cho tới khi bổ sung thông tin người giám hộ."
            />
          )}

          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4">
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Mã học viên</dt>
              <dd className="font-mono text-sm font-semibold text-slate-900">
                {student.student_code}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Ngày sinh</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {formatDateVi(student.date_of_birth)} ({student.age} tuổi)
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Số điện thoại</dt>
              <dd className="font-mono text-sm font-semibold text-slate-900">
                {student.phone?.trim() || 'Chưa cập nhật'}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-sm text-slate-500">Email</dt>
              <dd className="text-sm font-semibold text-slate-900">
                {student.email?.trim() || 'Chưa cập nhật'}
              </dd>
            </div>
          </dl>

          <div className="space-y-3 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Phụ huynh / Người giám hộ ({student.active_guardian_count} đang
                liên hệ)
              </h3>
              {student.is_minor && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Bắt buộc với học viên dưới 18 tuổi</span>
                </span>
              )}
            </div>

            {student.guardians.length === 0 ? (
              <EmptyState
                title="Chưa có thông tin người giám hộ"
                description={
                  student.is_minor
                    ? 'Học viên dưới 18 tuổi cần được bổ sung ít nhất một phụ huynh hoặc người giám hộ trước khi đăng ký lớp (thuộc module Quản lý người giám hộ).'
                    : 'Học viên đủ 18 tuổi nên không bắt buộc phải có người giám hộ.'
                }
              />
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {student.guardians.map((guardian) => (
                  <li
                    key={guardian.id}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {guardian.full_name}
                        </span>
                        <Badge variant="neutral">{guardian.relationship}</Badge>
                      </div>
                      <p className="text-xs text-slate-600">
                        <span className="font-mono">{guardian.phone}</span>
                        {guardian.email ? ` · ${guardian.email}` : ''}
                      </p>
                    </div>
                    <Badge variant={guardian.is_active ? 'success' : 'neutral'}>
                      {guardian.is_active ? 'Đang liên hệ' : 'Ngừng hoạt động'}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Lớp đã đăng ký ({student.enrollments.length})
              </h3>
              <Link
                href="/enrollments"
                className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
              >
                <span>Xem tất cả đăng ký</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {student.enrollments.length === 0 ? (
              <EmptyState
                title="Chưa đăng ký lớp nào"
                description="Học viên hiện chưa có lượt đăng ký lớp học nào trong hệ thống."
              />
            ) : (
              <ul className="space-y-3">
                {student.enrollments.map((enrollment) => (
                  <li
                    key={enrollment.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {enrollment.class_code} ·{' '}
                          {enrollment.course_name || enrollment.course_code}
                        </span>
                        <Badge
                          variant={
                            CLASS_STATUS_BADGE_VARIANTS[enrollment.class_status]
                          }
                        >
                          {CLASS_STATUS_LABELS[enrollment.class_status]}
                        </Badge>
                      </div>
                      <span className="text-sm font-semibold text-slate-900">
                        Phải thu: {formatVnd(enrollment.amount_due)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600">
                      Khai giảng {formatDateVi(enrollment.start_date)}
                      {enrollment.schedule_text
                        ? ` · ${enrollment.schedule_text}`
                        : ''}
                      {enrollment.discount_percent > 0
                        ? ` · Giảm ${enrollment.discount_percent}%`
                        : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
