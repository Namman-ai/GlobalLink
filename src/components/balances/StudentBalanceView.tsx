'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Download,
  Printer,
  Receipt,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  EmptyState,
  LoadingState,
  SelectInput,
  TableScrollContainer,
} from '@/components/ui';
import type {
  BalanceEnrollmentItem,
  BalanceStatusFilter,
} from '@/services/balances.service';
import { matchesBalanceStatusFilter } from '@/services/balances.service';
import type { CashierStudent, UserRole } from '@/types/database';
import {
  BALANCE_STATUS_BADGE_VARIANTS,
  BALANCE_STATUS_LABELS,
  buildEnrollmentBalancesCsv,
  formatDateVi,
  formatEnrollmentCode,
  formatVnd,
  formatVndDigits,
  triggerCsvDownload,
} from './format';

export interface StudentBalanceViewProps {
  student: CashierStudent | null;
  enrollments: readonly BalanceEnrollmentItem[];
  role: UserRole;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onRetry: () => void;
  onSelectEnrollment: (enrollmentId: string) => void;
}

export function StudentBalanceView({
  student,
  enrollments,
  role,
  loading,
  error,
  onBack,
  onRetry,
  onSelectEnrollment,
}: StudentBalanceViewProps) {
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<BalanceStatusFilter>('all');

  const isCashier = role === 'cashier';
  const isAdvisor = role === 'advisor';

  const classOptions = useMemo(() => {
    const map = new Map<string, { class_id: string; label: string }>();
    for (const row of enrollments) {
      if (!map.has(row.class_id)) {
        map.set(row.class_id, {
          class_id: row.class_id,
          label: `${row.class_code} · ${row.course_name}`,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, 'vi')
    );
  }, [enrollments]);

  const filteredRows = useMemo(() => {
    return enrollments.filter((row) => {
      if (classFilter !== 'all' && row.class_id !== classFilter) {
        return false;
      }
      return matchesBalanceStatusFilter(row.payment_status, statusFilter);
    });
  }, [enrollments, classFilter, statusFilter]);

  const totals = useMemo(() => {
    let appliedFee = 0;
    let discountAmount = 0;
    let amountDue = 0;
    let totalPaid = 0;
    let balance = 0;

    for (const row of filteredRows) {
      appliedFee += row.applied_fee;
      discountAmount += row.discount_amount;
      amountDue += row.amount_due;
      totalPaid += row.total_paid;
      balance += row.balance;
    }

    return { appliedFee, discountAmount, amountDue, totalPaid, balance };
  }, [filteredRows]);

  const displayStudentName =
    student?.full_name ?? enrollments[0]?.student_name ?? 'Học viên';
  const displayStudentCode =
    student?.student_code ?? enrollments[0]?.student_code ?? '';
  const displayStudentPhone =
    student?.phone ?? enrollments[0]?.student_phone ?? null;

  function handleExportCsv() {
    if (filteredRows.length === 0) {
      return;
    }
    const safeCode = (displayStudentCode || 'hoc-vien').replace(
      /[^a-zA-Z0-9_-]/g,
      '-'
    );
    const csv = buildEnrollmentBalancesCsv(filteredRows);
    triggerCsvDownload(`cong-no-${safeCode}.csv`, csv);
  }

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)] print:hidden"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Về danh sách công nợ</span>
      </button>

      {loading && <LoadingState label="Đang tải công nợ học viên..." />}

      {!loading && error && (
        <AlertBanner
          variant="error"
          title="Không thể tải công nợ học viên"
          message={error}
          onRetry={onRetry}
        />
      )}

      {!loading && !error && (
        <div className="space-y-5">
          <div className="glass-content flex flex-col gap-3 rounded-3xl p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
                  Học phí và công nợ
                </h2>
                {isAdvisor && <Badge variant="info">Chỉ xem</Badge>}
              </div>
              <p className="text-sm text-[var(--muted-foreground)] sm:text-base">
                <span className="font-semibold text-[var(--foreground)]">
                  {displayStudentName}
                </span>
                {displayStudentCode ? (
                  <>
                    {' '}
                    · <span className="font-mono">{displayStudentCode}</span>
                  </>
                ) : null}
                {displayStudentPhone ? (
                  <>
                    {' '}
                    · <span className="font-mono">{displayStudentPhone}</span>
                  </>
                ) : null}
              </p>
              <p
                className={`pt-1 text-xl font-extrabold tabular-nums ${
                  totals.balance > 0
                    ? 'text-[var(--warning-text)]'
                    : 'text-[var(--success)]'
                }`}
              >
                {totals.balance > 0
                  ? `Còn nợ ${formatVnd(totals.balance)}`
                  : 'Đã thu đủ học phí'}
              </p>
              <p className="text-sm text-[var(--muted-foreground)]">
                {isCashier
                  ? 'Chọn mã đăng ký để xem chi tiết hoặc thu học phí từng lớp.'
                  : 'Chỉ xem · Liên hệ Thu ngân để lập phiếu thu.'}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                <span>In bảng học phí</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={filteredRows.length === 0}
                onClick={handleExportCsv}
              >
                <Download className="h-4 w-4" />
                <span>Xuất CSV</span>
              </Button>
            </div>
          </div>

          {enrollments.length === 0 ? (
            <EmptyState
              title="Chưa có đăng ký"
              description="Học viên này hiện chưa có lượt đăng ký lớp học nào trong hệ thống nên chưa phát sinh công nợ."
              action={
                <Button variant="secondary" onClick={onBack}>
                  Quay lại danh sách công nợ
                </Button>
              }
            />
          ) : (
            <>
              <div className="glass-decorative flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between print:hidden">
                <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-xl">
                  <SelectInput
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    aria-label="Lọc theo khóa học hoặc lớp"
                  >
                    <option value="all">Tất cả khóa học / lớp</option>
                    {classOptions.map((opt) => (
                      <option key={opt.class_id} value={opt.class_id}>
                        {opt.label}
                      </option>
                    ))}
                  </SelectInput>

                  <SelectInput
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as BalanceStatusFilter)
                    }
                    aria-label="Lọc theo trạng thái thanh toán"
                  >
                    <option value="all">Mọi trạng thái</option>
                    <option value="outstanding">Còn nợ</option>
                    <option value="unpaid">Chưa thu</option>
                    <option value="partial">Thu một phần</option>
                    <option value="paid">Đã thu đủ</option>
                  </SelectInput>
                </div>

                <p className="text-xs tabular-nums text-[var(--muted-foreground)] sm:text-sm">
                  {filteredRows.length} đăng ký · VND · Giá gốc khi đăng ký
                </p>
              </div>

              {filteredRows.length === 0 ? (
                <EmptyState
                  title="Không có đăng ký khớp bộ lọc"
                  description="Thử chọn lại khóa học/lớp hoặc trạng thái thanh toán khác."
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setClassFilter('all');
                        setStatusFilter('all');
                      }}
                    >
                      Xóa bộ lọc
                    </Button>
                  }
                />
              ) : (
                <TableScrollContainer className="print:overflow-visible">
                  <table className="w-full min-w-[820px] border-collapse text-sm print:min-w-0">
                    <caption className="sr-only">
                      Bảng công nợ từng lượt đăng ký của {displayStudentName}
                    </caption>
                    <thead className="border-b border-[var(--border)] bg-white/55 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                      <tr>
                        <th scope="col" className="px-4 py-3 text-left">
                          Đăng ký / Lớp
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Giá gốc
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Giảm
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Phải thu
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Đã thu
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Còn nợ
                        </th>
                        <th scope="col" className="px-4 py-3 text-left">
                          Trạng thái
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3 text-right print:hidden"
                        >
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]/70 text-[var(--foreground)]">
                      {filteredRows.map((row) => (
                        <tr
                          key={row.enrollment_id}
                          className="transition-colors hover:bg-white/45"
                        >
                          <td className="px-4 py-3 align-middle">
                            <button
                              type="button"
                              onClick={() =>
                                onSelectEnrollment(row.enrollment_id)
                              }
                              className="group text-left"
                            >
                              <span className="inline-flex items-center gap-0.5 whitespace-nowrap font-mono text-xs font-semibold text-[var(--primary)] group-hover:underline">
                                <span>
                                  {formatEnrollmentCode(row.enrollment_id)}
                                </span>
                                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                              </span>
                              <span className="mt-0.5 block whitespace-nowrap font-semibold text-[var(--foreground)]">
                                {row.class_code}
                              </span>
                              <span className="block text-xs text-[var(--muted-foreground)]">
                                {row.course_name} ·{' '}
                                {formatDateVi(row.created_at)}
                              </span>
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right align-middle font-medium tabular-nums text-[var(--muted-foreground)]">
                            {formatVndDigits(row.applied_fee)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right align-middle tabular-nums text-[var(--muted-foreground)]">
                            {row.discount_amount > 0 ? (
                              <div>
                                <span>
                                  {formatVndDigits(row.discount_amount)}
                                </span>
                                <span className="block text-xs text-[var(--muted-foreground)]">
                                  {row.discount_percent}%
                                </span>
                              </div>
                            ) : (
                              '0'
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right align-middle font-semibold tabular-nums text-[var(--foreground)]">
                            {formatVndDigits(row.amount_due)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right align-middle font-medium tabular-nums text-[var(--success)]">
                            {formatVndDigits(row.total_paid)}
                          </td>
                          <td
                            className={`whitespace-nowrap px-4 py-3 text-right align-middle font-bold tabular-nums ${
                              row.balance > 0
                                ? 'text-[var(--warning-text)]'
                                : 'text-[var(--success)]'
                            }`}
                          >
                            {formatVndDigits(row.balance)}
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <Badge
                              variant={
                                BALANCE_STATUS_BADGE_VARIANTS[
                                  row.payment_status
                                ]
                              }
                            >
                              {BALANCE_STATUS_LABELS[row.payment_status]}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right align-middle print:hidden">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {isCashier && row.balance > 0 && (
                                <Link
                                  href={`/payments/new?enrollment_id=${row.enrollment_id}&student_id=${row.student_id}`}
                                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--primary)] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_6px_14px_var(--primary-soft)] transition-colors hover:bg-[var(--primary-hover)]"
                                >
                                  <Receipt className="h-3.5 w-3.5 shrink-0" />
                                  <span>Thu tiền</span>
                                </Link>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectEnrollment(row.enrollment_id)
                                }
                                className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-[#1f3a68]/10 hover:text-[var(--primary-hover)]"
                              >
                                <span>Chi tiết</span>
                                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-[var(--border)] bg-white/60 font-bold text-[var(--foreground)]">
                      <tr>
                        <td className="px-4 py-3">Tổng</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          {formatVndDigits(totals.appliedFee)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          {formatVndDigits(totals.discountAmount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                          {formatVndDigits(totals.amountDue)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-[var(--success)]">
                          {formatVndDigits(totals.totalPaid)}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-3 text-right tabular-nums ${
                            totals.balance > 0
                              ? 'text-[var(--warning-text)]'
                              : 'text-[var(--success)]'
                          }`}
                        >
                          {formatVndDigits(totals.balance)}
                        </td>
                        <td className="px-4 py-3" />
                        <td className="px-4 py-3 print:hidden" />
                      </tr>
                    </tfoot>
                  </table>
                </TableScrollContainer>
              )}

              <p className="text-xs text-[var(--muted-foreground)]">
                Đơn vị: VND. Học phí áp dụng được lưu cố định tại thời điểm đăng
                ký (BR09). Số còn nợ được tính bằng Số phải thu trừ Tổng các
                phiếu thu hợp lệ (BR11).
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
