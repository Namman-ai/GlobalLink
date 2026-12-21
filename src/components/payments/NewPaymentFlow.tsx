'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  ListChecks,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FormField,
  LoadingState,
  PageHeader,
  SelectInput,
  TextareaInput,
  TextInput,
  type DataTableColumn,
} from '@/components/ui';
import type {
  EnrollmentDetail,
  EnrollmentListItem,
} from '@/services/enrollments.service';
import { MAX_PAYMENT_NOTE_LENGTH } from '@/services/payments.service';
import type {
  CreatedPaymentResult,
  ListPaymentsResult,
  PaymentListItem,
} from '@/services/payments.service';
import type { PaginatedResult } from '@/types/api';
import type { CashierStudent, PaymentMethod } from '@/types/database';
import {
  formatAmountDigits,
  formatDateTimeVi,
  formatDateVi,
  formatEnrollmentCode,
  formatPaymentCode,
  formatTimeVi,
  formatVnd,
  PAYMENT_METHOD_BADGE_VARIANTS,
  PAYMENT_METHOD_LABELS,
  readApiResponse,
} from './format';
import {
  classifyPaymentSubmitError,
  evaluatePaymentDraft,
  getEnrollmentPaymentStatus,
} from './payment-flow';

export interface NewPaymentFlowProps {
  initialStudentId?: string;
  initialEnrollmentId?: string;
}

type StepNumber = 1 | 2 | 3;

type Step3SubState =
  | 'form'
  | 'confirm'
  | 'balance_changed'
  | 'uncertain'
  | 'success';

interface PendingSubmission {
  enrollmentId: string;
  amount: number;
  method: PaymentMethod;
  note: string | null;
  balanceBeforeSubmit: number;
}

export function NewPaymentFlow({
  initialStudentId,
  initialEnrollmentId,
}: NewPaymentFlowProps) {
  const [step, setStep] = useState<StepNumber>(
    initialEnrollmentId ? 3 : initialStudentId ? 2 : 1
  );

  // Bước 1: Tìm & chọn học viên
  const [studentSearch, setStudentSearch] = useState('');
  const [debouncedStudentSearch, setDebouncedStudentSearch] = useState('');
  const [students, setStudents] = useState<CashierStudent[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(
    !initialStudentId && !initialEnrollmentId
  );
  const [studentsError, setStudentsError] = useState<string | null>(null);
  const [studentsReloadTick, setStudentsReloadTick] = useState(0);
  const [selectedStudent, setSelectedStudent] =
    useState<CashierStudent | null>(null);

  // Bước 2: Danh sách đăng ký & công nợ của học viên
  const [enrollments, setEnrollments] = useState<EnrollmentListItem[]>([]);
  const [enrollmentsLoading, setEnrollmentsLoading] = useState(false);
  const [enrollmentsError, setEnrollmentsError] = useState<string | null>(null);
  const [selectedEnrollment, setSelectedEnrollment] =
    useState<EnrollmentDetail | null>(null);
  const [enrollmentLoading, setEnrollmentLoading] = useState(
    Boolean(initialEnrollmentId)
  );
  const [enrollmentError, setEnrollmentError] = useState<string | null>(null);

  // Lịch sử phiếu thu của lượt đăng ký đang chọn
  const [historyPayments, setHistoryPayments] = useState<PaymentListItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Bước 3: Biểu mẫu & xác nhận lập phiếu thu
  const [subState, setSubState] = useState<Step3SubState>('form');
  const [rawAmount, setRawAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    amount?: string;
    method?: string;
    note?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [pendingSubmit, setPendingSubmit] = useState<PendingSubmission | null>(
    null
  );
  const [balanceChangeNotice, setBalanceChangeNotice] = useState<{
    previousBalance: number;
    latestBalance: number;
    attemptedAmount: number;
  } | null>(null);
  const [reconciling, setReconciling] = useState(false);
  const [reconcileMessage, setReconcileMessage] = useState<string | null>(null);
  const [createdPayment, setCreatedPayment] =
    useState<CreatedPaymentResult | null>(null);

  // Cảnh báo rời biểu mẫu khi đã nhập dữ liệu chưa lưu
  const [pendingLeaveAction, setPendingLeaveAction] = useState<
    (() => void) | null
  >(null);

  const initializedContextRef = useRef(false);

  const hasUnsavedDraft =
    step === 3 &&
    (subState === 'form' || subState === 'confirm') &&
    (rawAmount.trim() !== '' || note.trim() !== '');

  useEffect(() => {
    if (!hasUnsavedDraft) {
      return;
    }
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedDraft]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedStudentSearch(studentSearch);
    }, 250);
    return () => clearTimeout(timer);
  }, [studentSearch]);

  // Tải danh sách học viên cho Bước 1
  useEffect(() => {
    if (step !== 1) {
      return;
    }
    let active = true;
    Promise.resolve()
      .then(async () => {
        if (!active) {
          return;
        }
        setStudentsLoading(true);
        setStudentsError(null);
        const params = new URLSearchParams({
          page: '1',
          pageSize: '20',
        });
        if (debouncedStudentSearch.trim()) {
          params.set('search', debouncedStudentSearch.trim());
        }
        const res = await fetch(`/api/students?${params.toString()}`);
        const parsed =
          await readApiResponse<PaginatedResult<CashierStudent>>(res);
        if (!active) {
          return;
        }
        if (!parsed.ok) {
          setStudentsError(parsed.error.message);
          return;
        }
        setStudents(parsed.data.items);
      })
      .catch(() => {
        if (active) {
          setStudentsError(
            'Không thể tải danh sách học viên. Vui lòng thử lại.'
          );
        }
      })
      .finally(() => {
        if (active) {
          setStudentsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [step, debouncedStudentSearch, studentsReloadTick]);

  const loadStudentEnrollments = useCallback(async (studentId: string) => {
    setEnrollmentsLoading(true);
    setEnrollmentsError(null);
    try {
      const res = await fetch(
        `/api/enrollments?student_id=${encodeURIComponent(studentId)}&page=1&pageSize=100`
      );
      const parsed =
        await readApiResponse<PaginatedResult<EnrollmentListItem>>(res);
      if (!parsed.ok) {
        setEnrollmentsError(parsed.error.message);
        return;
      }
      setEnrollments(parsed.data.items);
    } catch {
      setEnrollmentsError(
        'Không thể tải danh sách đăng ký của học viên. Vui lòng thử lại.'
      );
    } finally {
      setEnrollmentsLoading(false);
    }
  }, []);

  const loadEnrollmentHistory = useCallback(async (enrollmentId: string) => {
    setHistoryLoading(true);
    try {
      const res = await fetch(
        `/api/payments?enrollment_id=${encodeURIComponent(enrollmentId)}&page=1&pageSize=50`
      );
      const parsed = await readApiResponse<ListPaymentsResult>(res);
      if (parsed.ok) {
        setHistoryPayments(parsed.data.items);
      }
    } catch {
      // Lịch sử hỗ trợ đối chiếu; không chặn luồng lập phiếu thu
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadEnrollmentDetailForStep3 = useCallback(
    async (enrollmentId: string) => {
      setEnrollmentLoading(true);
      setEnrollmentError(null);
      try {
        const res = await fetch(`/api/enrollments/${enrollmentId}`);
        const parsed = await readApiResponse<EnrollmentDetail>(res);
        if (!parsed.ok) {
          setEnrollmentError(parsed.error.message);
          return null;
        }
        setSelectedEnrollment(parsed.data);
        setSelectedStudent((prev) =>
          prev && prev.id === parsed.data.student_id
            ? prev
            : {
                id: parsed.data.student_id,
                student_code: parsed.data.student_code,
                full_name: parsed.data.student_name,
                phone: parsed.data.student_phone,
              }
        );
        void loadEnrollmentHistory(enrollmentId);
        return parsed.data;
      } catch {
        setEnrollmentError(
          'Không thể tải thông tin công nợ lượt đăng ký. Vui lòng thử lại.'
        );
        return null;
      } finally {
        setEnrollmentLoading(false);
      }
    },
    [loadEnrollmentHistory]
  );

  // Nạp ngữ cảnh ban đầu khi vào từ /students/[id] hoặc /enrollments/[id]
  useEffect(() => {
    if (initializedContextRef.current) {
      return;
    }
    initializedContextRef.current = true;

    if (initialEnrollmentId) {
      void Promise.resolve().then(() =>
        loadEnrollmentDetailForStep3(initialEnrollmentId)
      );
      return;
    }

    if (initialStudentId) {
      void Promise.resolve().then(async () => {
        setEnrollmentsLoading(true);
        setEnrollmentsError(null);
        try {
          const [studentRes, enrollRes] = await Promise.all([
            fetch(`/api/students/${initialStudentId}`).then((r) =>
              readApiResponse<CashierStudent>(r)
            ),
            fetch(
              `/api/enrollments?student_id=${encodeURIComponent(initialStudentId)}&page=1&pageSize=100`
            ).then((r) =>
              readApiResponse<PaginatedResult<EnrollmentListItem>>(r)
            ),
          ]);
          if (studentRes.ok) {
            setSelectedStudent(studentRes.data);
          } else {
            setEnrollmentsError(studentRes.error.message);
            setEnrollmentsLoading(false);
            return;
          }
          if (enrollRes.ok) {
            setEnrollments(enrollRes.data.items);
          } else {
            setEnrollmentsError(enrollRes.error.message);
          }
        } catch {
          setEnrollmentsError(
            'Không thể tải thông tin học viên và công nợ. Vui lòng thử lại.'
          );
        } finally {
          setEnrollmentsLoading(false);
        }
      });
    }
  }, [
    initialEnrollmentId,
    initialStudentId,
    loadEnrollmentDetailForStep3,
  ]);

  function resetDraftForm() {
    setSubState('form');
    setRawAmount('');
    setMethod('cash');
    setNote('');
    setFormError(null);
    setFieldErrors({});
    setPendingSubmit(null);
    setBalanceChangeNotice(null);
    setReconcileMessage(null);
    setCreatedPayment(null);
  }

  function runWithLeaveGuard(action: () => void) {
    if (hasUnsavedDraft) {
      setPendingLeaveAction(() => action);
      return;
    }
    action();
  }

  function handleSelectStudent(student: CashierStudent) {
    setSelectedStudent(student);
    setSelectedEnrollment(null);
    resetDraftForm();
    setStep(2);
    void loadStudentEnrollments(student.id);
  }

  function handleSelectEnrollment(item: EnrollmentListItem) {
    resetDraftForm();
    setStep(3);
    void loadEnrollmentDetailForStep3(item.id);
  }

  function handleBackToStudentEnrollments() {
    runWithLeaveGuard(() => {
      resetDraftForm();
      if (selectedStudent) {
        setStep(2);
        void loadStudentEnrollments(selectedStudent.id);
      } else {
        setStep(1);
      }
    });
  }

  function handleBackToStudentSearch() {
    runWithLeaveGuard(() => {
      resetDraftForm();
      setSelectedEnrollment(null);
      setSelectedStudent(null);
      setStep(1);
    });
  }

  function handleCheckDraft() {
    if (!selectedEnrollment) {
      return;
    }
    const currentBalance =
      selectedEnrollment.balance ?? selectedEnrollment.amount_due;

    const evaluation = evaluatePaymentDraft({
      rawAmount,
      currentBalance,
      method,
      note,
    });

    if (!evaluation.valid) {
      setFormError(null);
      setFieldErrors({
        [evaluation.field ?? 'amount']: evaluation.error,
      });
      return;
    }

    setFormError(null);
    setFieldErrors({});
    setPendingSubmit({
      enrollmentId: selectedEnrollment.id,
      amount: evaluation.amount,
      method: evaluation.method,
      note: evaluation.note,
      balanceBeforeSubmit: currentBalance,
    });
    setSubState('confirm');
  }

  async function handleConfirmSubmit() {
    if (!pendingSubmit || !selectedEnrollment) {
      return;
    }
    setSubmitting(true);
    setFormError(null);
    setReconcileMessage(null);

    try {
      const response = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enrollment_id: pendingSubmit.enrollmentId,
          amount: pendingSubmit.amount,
          method: pendingSubmit.method,
          note: pendingSubmit.note,
        }),
      });

      const res = await readApiResponse<CreatedPaymentResult>(response);
      if (!res.ok) {
        const kind = classifyPaymentSubmitError({
          code: res.error.code,
          status: res.error.status,
        });

        if (kind === 'uncertain_reconcile') {
          setSubState('uncertain');
          return;
        }

        if (kind === 'balance_changed_or_exceeded') {
          const refreshed = await loadEnrollmentDetailForStep3(
            pendingSubmit.enrollmentId
          );
          const latestBalance =
            refreshed?.balance ?? refreshed?.amount_due ?? 0;
          setBalanceChangeNotice({
            previousBalance: pendingSubmit.balanceBeforeSubmit,
            latestBalance,
            attemptedAmount: pendingSubmit.amount,
          });
          setSubState('balance_changed');
          return;
        }

        if (kind === 'invalid_amount') {
          setFieldErrors({ amount: res.error.message });
          setSubState('form');
          return;
        }

        setFormError(res.error.message);
        setSubState('form');
        return;
      }

      setCreatedPayment(res.data);
      setRawAmount('');
      setNote('');
      setSubState('success');
      void loadEnrollmentDetailForStep3(pendingSubmit.enrollmentId);
    } catch {
      setSubState('uncertain');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReconcileTransaction() {
    if (!selectedEnrollment) {
      return;
    }
    setReconciling(true);
    setReconcileMessage(null);
    try {
      const [enrollDetail, historyRes] = await Promise.all([
        loadEnrollmentDetailForStep3(selectedEnrollment.id),
        fetch(
          `/api/payments?enrollment_id=${encodeURIComponent(selectedEnrollment.id)}&page=1&pageSize=50`
        ).then((r) => readApiResponse<ListPaymentsResult>(r)),
      ]);

      if (historyRes.ok) {
        setHistoryPayments(historyRes.data.items);
        const latestReceipt = historyRes.data.items[0];
        if (
          pendingSubmit &&
          latestReceipt &&
          latestReceipt.amount === pendingSubmit.amount &&
          latestReceipt.method === pendingSubmit.method &&
          (enrollDetail?.balance ?? latestReceipt.enrollment_balance) <
            pendingSubmit.balanceBeforeSubmit
        ) {
          setReconcileMessage(
            `Đã đối chiếu: Phiếu ${formatPaymentCode(latestReceipt.id)} (${formatVnd(latestReceipt.amount)}) đã được ghi nhận lúc ${formatDateTimeVi(latestReceipt.paid_at)}. Không cần lập lại.`
          );
          return;
        }
      }

      setReconcileMessage(
        'Đã cập nhật lại danh sách phiếu thu và công nợ mới nhất của đăng ký này. Hãy kiểm tra lịch sử bên dưới trước khi thu lại.'
      );
    } catch {
      setReconcileMessage(
        'Vẫn chưa thể kết nối để đối chiếu. Vui lòng thử lại sau vài giây.'
      );
    } finally {
      setReconciling(false);
    }
  }

  const enrollmentColumns: DataTableColumn<EnrollmentListItem>[] = [
    {
      key: 'enrollment',
      header: 'Đăng ký / Lớp',
      cell: (row) => (
        <div>
          <p className="whitespace-nowrap font-mono text-xs font-semibold text-[var(--primary)]">
            {formatEnrollmentCode(row.id)}
          </p>
          <p className="whitespace-nowrap font-semibold text-[var(--foreground)]">{row.class_code}</p>
          <p className="text-xs text-[var(--muted-foreground)]">{row.course_name}</p>
        </div>
      ),
    },
    {
      key: 'applied_fee',
      header: 'Học phí gốc',
      align: 'right',
      cell: (row) => (
        <div className="text-right">
          <span className="whitespace-nowrap tabular-nums text-[var(--foreground)]/85">{formatVnd(row.applied_fee)}</span>
          {row.discount_percent > 0 && (
            <span className="mt-0.5 block text-xs tabular-nums text-[var(--muted-foreground)]">
              Giảm {row.discount_percent}%
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'amount_due',
      header: 'Phải thu',
      align: 'right',
      cell: (row) => (
        <span className="whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
          {formatVnd(row.amount_due)}
        </span>
      ),
    },
    {
      key: 'total_paid',
      header: 'Đã thu',
      align: 'right',
      cell: (row) => (
        <span className="whitespace-nowrap font-semibold tabular-nums text-[var(--success)]">
          {formatVnd(row.total_paid ?? 0)}
        </span>
      ),
    },
    {
      key: 'balance',
      header: 'Còn nợ',
      align: 'right',
      cell: (row) => {
        const bal = row.balance ?? row.amount_due;
        return (
          <span
            className={`whitespace-nowrap font-bold tabular-nums ${
              bal > 0 ? 'text-[var(--warning-text)]' : 'text-[var(--success)]'
            }`}
          >
            {formatVnd(bal)}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Trạng thái',
      cell: (row) => {
        const bal = row.balance ?? row.amount_due;
        const paid = row.total_paid ?? 0;
        const status = getEnrollmentPaymentStatus(row.amount_due, paid, bal);
        return <Badge variant={status.variant}>{status.label}</Badge>;
      },
    },
    {
      key: 'action',
      header: 'Thao tác',
      align: 'right',
      cell: (row) => {
        const bal = row.balance ?? row.amount_due;
        if (bal > 0) {
          return (
            <Button
              size="sm"
              onClick={() => handleSelectEnrollment(row)}
              aria-label={`Lập phiếu thu cho ${formatEnrollmentCode(row.id)}`}
            >
              <Receipt className="h-3.5 w-3.5" />
              <span>Lập phiếu thu</span>
            </Button>
          );
        }
        return (
          <Link
            href={`/payments?enrollment_id=${row.id}`}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-white/75 px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
          >
            <span>Xem phiếu</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        );
      },
    },
  ];

  const totalStudentDue = enrollments.reduce((s, e) => s + e.amount_due, 0);
  const totalStudentPaid = enrollments.reduce(
    (s, e) => s + (e.total_paid ?? 0),
    0
  );
  const totalStudentBalance = enrollments.reduce(
    (s, e) => s + (e.balance ?? e.amount_due),
    0
  );

  const currentBalance =
    selectedEnrollment !== null
      ? (selectedEnrollment.balance ?? selectedEnrollment.amount_due)
      : 0;
  const currentTotalPaid =
    selectedEnrollment !== null ? (selectedEnrollment.total_paid ?? 0) : 0;

  const liveDraftPreview =
    step === 3 && subState === 'form' && rawAmount.trim() !== ''
      ? evaluatePaymentDraft({
          rawAmount,
          currentBalance,
          method,
          note,
        })
      : null;

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title="Lập phiếu thu học phí"
          description="Tìm học viên, chọn đăng ký còn nợ và xác nhận khoản thu. Phiếu thu đã lập không thể sửa hoặc xóa (BR12)."
          actions={
            <Link
              href="/payments"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-white/75 px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
            >
              <ListChecks className="h-4 w-4" />
              <span>Sổ phiếu thu</span>
            </Link>
          }
        />
      </div>

      {/* Thanh chỉ dẫn 3 bước */}
      <nav
        aria-label="Các bước lập phiếu thu"
        className="glass-decorative grid grid-cols-1 gap-2 rounded-2xl p-2 md:grid-cols-3 print:hidden"
      >
        {[
          { num: 1 as StepNumber, label: '1. Chọn học viên' },
          { num: 2 as StepNumber, label: '2. Chọn đăng ký còn nợ' },
          { num: 3 as StepNumber, label: '3. Nhập & xác nhận thu' },
        ].map((item) => {
          const isCurrent = step === item.num;
          const isDone = step > item.num;
          return (
            <div
              key={item.num}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                isCurrent
                  ? 'bg-white text-[var(--primary)] shadow-xs'
                  : isDone
                    ? 'bg-[#1f6e59]/12 text-[var(--success)]'
                    : 'text-[var(--muted-foreground)]'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  isCurrent
                    ? 'bg-[var(--primary)] text-white'
                    : isDone
                      ? 'bg-[var(--success)] text-white'
                      : 'bg-[#1a2130]/10 text-[var(--muted-foreground)]'
                }`}
              >
                {item.num}
              </span>
              <span className="truncate">{item.label}</span>
            </div>
          );
        })}
      </nav>

      {/* BƯỚC 1: Tìm và chọn học viên */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="glass-decorative rounded-2xl p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <TextInput
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Tìm theo mã học viên (HV-...), họ tên hoặc số điện thoại..."
                aria-label="Tìm học viên để lập phiếu thu"
                className="pl-10"
              />
            </div>
            <p className="mt-2 text-xs text-[var(--muted-foreground)]">
              Hiển thị thông tin tra cứu giới hạn (mã học viên, họ tên, số điện
              thoại) theo phạm vi Thu ngân (NFR03).
            </p>
          </div>

          {studentsLoading && (
            <LoadingState label="Đang tra cứu học viên..." />
          )}

          {!studentsLoading && studentsError && (
            <AlertBanner
              variant="error"
              title="Lỗi tra cứu học viên"
              message={studentsError}
              onRetry={() => setStudentsReloadTick((t) => t + 1)}
            />
          )}

          {!studentsLoading && !studentsError && students.length === 0 && (
            <EmptyState
              title="Không tìm thấy học viên phù hợp"
              description={
                debouncedStudentSearch.trim()
                  ? `Không có học viên nào khớp từ khóa "${debouncedStudentSearch.trim()}". Thử kiểm tra lại mã học viên hoặc số điện thoại.`
                  : 'Chưa có hồ sơ học viên nào trong hệ thống.'
              }
              action={
                debouncedStudentSearch.trim() ? (
                  <Button
                    variant="secondary"
                    onClick={() => setStudentSearch('')}
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Xóa từ khóa tìm kiếm</span>
                  </Button>
                ) : undefined
              }
            />
          )}

          {!studentsLoading && !studentsError && students.length > 0 && (
            <div className="glass-content divide-y divide-[var(--border)]/70 overflow-hidden rounded-3xl">
              {students.map((student) => (
                <div
                  key={student.id}
                  className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-white/50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--foreground)]">
                        {student.full_name}
                      </span>
                      <Badge variant="info">{student.student_code}</Badge>
                    </div>
                    <p className="font-mono text-xs tabular-nums text-[var(--muted-foreground)]">
                      SĐT: {student.phone?.trim() || 'Chưa cập nhật'}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      href={`/payments?student_id=${student.id}`}
                      className="rounded-full border border-[var(--border)] bg-white/75 px-3.5 py-1.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
                    >
                      Phiếu đã lập
                    </Link>
                    <Button
                      size="sm"
                      onClick={() => handleSelectStudent(student)}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Chọn học viên</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BƯỚC 2: Công nợ các đăng ký của học viên */}
      {step === 2 && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={handleBackToStudentSearch}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Chọn học viên khác</span>
          </button>

          {selectedStudent && (
            <div className="glass-content flex flex-col gap-4 rounded-3xl p-5 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">{selectedStudent.student_code}</Badge>
                  <span className="text-xs tabular-nums text-[var(--muted-foreground)]">
                    SĐT: {selectedStudent.phone?.trim() || 'Chưa cập nhật'}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold tracking-[-0.02em] text-[var(--foreground)]">
                  {selectedStudent.full_name}
                </h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Chọn một đăng ký còn nợ để lập phiếu thu học phí.
                </p>
              </div>

              <div className="glass-decorative grid grid-cols-1 gap-2.5 rounded-2xl px-4 py-3 text-left sm:grid-cols-3 sm:gap-3 sm:text-right">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[var(--muted-foreground)]">
                    Phải thu
                  </p>
                  <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-[var(--foreground)]">
                    {formatVnd(totalStudentDue)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[var(--muted-foreground)]">
                    Đã thu
                  </p>
                  <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-[var(--success)]">
                    {formatVnd(totalStudentPaid)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[var(--muted-foreground)]">
                    Còn nợ
                  </p>
                  <p
                    className={`whitespace-nowrap text-sm font-extrabold tabular-nums ${
                      totalStudentBalance > 0
                        ? 'text-[var(--warning-text)]'
                        : 'text-[var(--success)]'
                    }`}
                  >
                    {formatVnd(totalStudentBalance)}
                  </p>
                </div>
              </div>
            </div>
          )}

          <DataTable
            columns={enrollmentColumns}
            data={enrollments}
            rowKey={(row) => row.id}
            loading={enrollmentsLoading}
            error={enrollmentsError}
            onRetry={() => {
              if (selectedStudent) {
                void loadStudentEnrollments(selectedStudent.id);
              }
            }}
            emptyTitle="Học viên chưa có đăng ký lớp nào"
            emptyDescription="Học viên này hiện chưa được nhân viên tư vấn đăng ký vào lớp học nào nên chưa phát sinh khoản phải thu."
            emptyAction={
              <Button variant="secondary" onClick={handleBackToStudentSearch}>
                Chọn học viên khác
              </Button>
            }
            caption="Danh sách đăng ký và công nợ của học viên"
            minWidthClassName="min-w-[820px]"
          />
        </div>
      )}

      {/* BƯỚC 3: Nhập khoản thu, xác nhận & kết quả */}
      {step === 3 && (
        <div className="mx-auto max-w-3xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <button
              type="button"
              onClick={handleBackToStudentEnrollments}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Về công nợ học viên</span>
            </button>

            <button
              type="button"
              onClick={handleBackToStudentSearch}
              className="text-sm font-semibold text-[var(--primary)] hover:text-[var(--primary-hover)] hover:underline"
            >
              Tìm học viên khác
            </button>
          </div>

          {enrollmentLoading && !selectedEnrollment && (
            <LoadingState label="Đang tải thông tin công nợ đăng ký..." />
          )}

          {!enrollmentLoading && enrollmentError && !selectedEnrollment && (
            <AlertBanner
              variant="error"
              title="Không thể tải thông tin đăng ký"
              message={enrollmentError}
              onRetry={() => {
                if (initialEnrollmentId) {
                  void loadEnrollmentDetailForStep3(initialEnrollmentId);
                }
              }}
            />
          )}

          {selectedEnrollment && (
            <>
              {/* Trạng thái thành công (Figma 39:647) */}
              {subState === 'success' && createdPayment && (
                <div className="glass-content glass-lift space-y-5 rounded-3xl border-[#1f6e59]/25 p-6 sm:p-7 print:border-slate-300 print:shadow-none">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="success">
                          <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                          Đã lập phiếu thu
                        </Badge>
                        <Badge variant="info">
                          {formatPaymentCode(createdPayment.id)}
                        </Badge>
                        {(createdPayment.balance ?? currentBalance) <= 0 && (
                          <Badge variant="success">Đã thu đủ</Badge>
                        )}
                      </div>
                      <h3 className="text-xl font-extrabold tracking-[-0.02em] text-[var(--foreground)]">
                        Đã lập phiếu thu thành công
                      </h3>
                      <p className="text-sm text-[var(--muted-foreground)]">
                        {selectedEnrollment.student_name} ·{' '}
                        {selectedEnrollment.student_code} ·{' '}
                        {formatEnrollmentCode(selectedEnrollment.id)} ·{' '}
                        {selectedEnrollment.class_code} (
                        {selectedEnrollment.course_name})
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2 print:hidden">
                      <Button
                        variant="secondary"
                        onClick={() => window.print()}
                      >
                        <Printer className="h-4 w-4" />
                        <span>In phiếu thu</span>
                      </Button>
                    </div>
                  </div>

                  <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4 sm:px-5">
                    <div className="flex items-center justify-between gap-3 py-3 text-sm">
                      <dt className="text-[var(--muted-foreground)]">Mã phiếu</dt>
                      <dd className="font-mono font-semibold text-[var(--foreground)]">
                        {formatPaymentCode(createdPayment.id)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3 text-sm">
                      <dt className="text-[var(--muted-foreground)]">Thời điểm</dt>
                      <dd className="font-semibold tabular-nums text-[var(--foreground)]">
                        {formatDateTimeVi(createdPayment.paid_at)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3 text-sm">
                      <dt className="text-[var(--muted-foreground)]">Người lập</dt>
                      <dd className="font-semibold text-[var(--foreground)]">
                        {createdPayment.created_by_name ?? 'Thu ngân'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3 text-sm">
                      <dt className="text-[var(--muted-foreground)]">Phương thức</dt>
                      <dd className="font-semibold text-[var(--foreground)]">
                        {PAYMENT_METHOD_LABELS[createdPayment.method]}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3 py-3 text-sm">
                      <dt className="shrink-0 text-[var(--muted-foreground)]">Ghi chú</dt>
                      <dd className="min-w-0 break-words text-right font-medium text-[var(--foreground)]/85">
                        {createdPayment.note ?? 'Không có ghi chú'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3.5 text-sm">
                      <dt className="font-semibold text-[var(--foreground)]">
                        Số tiền thu
                      </dt>
                      <dd className="whitespace-nowrap text-lg font-extrabold tabular-nums text-[var(--primary)]">
                        {formatVnd(createdPayment.amount)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-3.5 text-sm">
                      <dt className="font-semibold text-[var(--foreground)]">
                        Nợ lớp này sau lần thu
                      </dt>
                      <dd
                        className={`shrink-0 whitespace-nowrap text-lg font-extrabold tabular-nums ${
                          (createdPayment.balance ?? currentBalance) > 0
                            ? 'text-[var(--warning-text)]'
                            : 'text-[var(--success)]'
                        }`}
                      >
                        {formatVnd(createdPayment.balance ?? currentBalance)}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4 print:hidden">
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/payments?id=${createdPayment.id}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white/75 px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
                      >
                        <span>Xem trong sổ phiếu thu</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                      <Button
                        variant="secondary"
                        onClick={handleBackToStudentSearch}
                      >
                        Lập phiếu thu mới
                      </Button>
                    </div>

                    {(createdPayment.balance ?? currentBalance) > 0 && (
                      <Button
                        onClick={() => {
                          resetDraftForm();
                          setSubState('form');
                        }}
                      >
                        <Receipt className="h-4 w-4" />
                        <span>Thu tiếp cho đăng ký này</span>
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Các trạng thái nhập / xác nhận / đối chiếu / dư nợ thay đổi */}
              {subState !== 'success' && (
                <div className="glass-content space-y-5 rounded-3xl p-6 sm:p-7">
                  {/* Đầu thẻ: học viên & đăng ký + tổng hợp công nợ */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="info">
                            {formatEnrollmentCode(selectedEnrollment.id)}
                          </Badge>
                          <Badge
                            variant={
                              getEnrollmentPaymentStatus(
                                selectedEnrollment.amount_due,
                                currentTotalPaid,
                                currentBalance
                              ).variant
                            }
                          >
                            {
                              getEnrollmentPaymentStatus(
                                selectedEnrollment.amount_due,
                                currentTotalPaid,
                                currentBalance
                              ).label
                            }
                          </Badge>
                        </div>
                        <h3 className="mt-2 text-lg font-extrabold tracking-[-0.02em] text-[var(--foreground)]">
                          {selectedEnrollment.student_name} ·{' '}
                          <span className="font-mono text-base font-semibold text-[var(--muted-foreground)]">
                            {selectedEnrollment.student_code}
                          </span>
                        </h3>
                        <p className="text-sm text-[var(--muted-foreground)]">
                          {selectedEnrollment.class_code} ·{' '}
                          {selectedEnrollment.course_name}
                          {selectedEnrollment.student_phone
                            ? ` · SĐT ${selectedEnrollment.student_phone}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <dl className="glass-decorative grid grid-cols-1 gap-2 rounded-2xl p-4 sm:grid-cols-3">
                      <div>
                        <dt className="text-xs font-semibold text-[var(--muted-foreground)]">Phải thu</dt>
                        <dd className="mt-0.5 whitespace-nowrap text-base font-semibold tabular-nums text-[var(--foreground)]">
                          {formatVnd(selectedEnrollment.amount_due)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold text-[var(--muted-foreground)]">Đã thu</dt>
                        <dd className="mt-0.5 whitespace-nowrap text-base font-semibold tabular-nums text-[var(--success)]">
                          {formatVnd(currentTotalPaid)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold text-[var(--muted-foreground)]">
                          Còn nợ lớp này
                        </dt>
                        <dd
                          className={`mt-0.5 whitespace-nowrap text-lg font-extrabold tabular-nums ${
                            currentBalance > 0
                              ? 'text-[var(--warning-text)]'
                              : 'text-[var(--success)]'
                          }`}
                        >
                          {formatVnd(currentBalance)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Trường hợp đăng ký đã thu đủ (UC08 A3 / Figma 262:1282) */}
                  {currentBalance <= 0 && subState === 'form' && (
                    <div className="space-y-4">
                      <AlertBanner
                        variant="success"
                        title="Đăng ký này đã thu đủ học phí"
                        message="Số còn nợ hiện tại là 0 đ nên không thể lập thêm phiếu thu cho lượt đăng ký này (BR11)."
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          variant="secondary"
                          onClick={handleBackToStudentEnrollments}
                        >
                          Chọn đăng ký khác
                        </Button>
                        <Link
                          href={`/payments?enrollment_id=${selectedEnrollment.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] hover:bg-[var(--primary-hover)]"
                        >
                          <span>Xem phiếu thu của đăng ký</span>
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* Trạng thái Dư nợ vừa thay đổi (Figma 39:1524) */}
                  {subState === 'balance_changed' && balanceChangeNotice && (
                    <div className="space-y-4 border-t border-[var(--border)] pt-4">
                      <AlertBanner
                        variant="warning"
                        title="Dư nợ vừa thay đổi"
                        message={`Dư nợ đã giảm từ ${formatVnd(balanceChangeNotice.previousBalance)} xuống ${formatVnd(balanceChangeNotice.latestBalance)}. Chưa ghi khoản ${formatVnd(balanceChangeNotice.attemptedAmount)} bạn vừa nhập. Hãy kiểm tra lại số tiền.`}
                      />
                      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <Button
                          variant="secondary"
                          onClick={handleBackToStudentEnrollments}
                        >
                          Về công nợ học viên
                        </Button>
                        <Button
                          onClick={() => {
                            setSubState('form');
                            setFieldErrors({});
                          }}
                        >
                          Xem lại số tiền
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Trạng thái Mất phản hồi / Chờ đối chiếu (Figma 39:2353) */}
                  {subState === 'uncertain' && (
                    <div className="space-y-4 border-t border-[var(--border)] pt-4">
                      <AlertBanner
                        variant="warning"
                        title="Chưa rõ kết quả thu — Cần kiểm tra giao dịch"
                        message="Mất kết nối hoặc máy chủ không phản hồi kịp khi lưu. Hãy kiểm tra danh sách phiếu của đăng ký này trước khi thu lại để tránh ghi trùng."
                      />

                      {pendingSubmit && (
                        <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4 text-sm">
                          <div className="flex items-center justify-between py-2.5">
                            <dt className="text-[var(--muted-foreground)]">Số tiền vừa gửi</dt>
                            <dd className="whitespace-nowrap font-bold tabular-nums text-[var(--foreground)]">
                              {formatVnd(pendingSubmit.amount)}
                            </dd>
                          </div>
                          <div className="flex items-center justify-between py-2.5">
                            <dt className="text-[var(--muted-foreground)]">Phương thức</dt>
                            <dd className="font-semibold text-[var(--foreground)]">
                              {PAYMENT_METHOD_LABELS[pendingSubmit.method]}
                            </dd>
                          </div>
                        </dl>
                      )}

                      {reconcileMessage && (
                        <AlertBanner
                          variant="info"
                          title="Kết quả đối chiếu"
                          message={reconcileMessage}
                        />
                      )}

                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setSubState('form');
                            setReconcileMessage(null);
                          }}
                        >
                          Quay lại biểu mẫu
                        </Button>
                        <Button
                          loading={reconciling}
                          loadingText="Đang kiểm tra..."
                          onClick={() => void handleReconcileTransaction()}
                        >
                          <RefreshCw className="h-4 w-4" />
                          <span>Kiểm tra kết quả</span>
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Biểu mẫu nhập khoản thu (Figma 39:183) */}
                  {currentBalance > 0 && subState === 'form' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleCheckDraft();
                      }}
                      className="space-y-4 border-t border-[var(--border)] pt-5"
                    >
                      {formError && (
                        <AlertBanner
                          variant="error"
                          title="Không thể lập phiếu thu"
                          message={formError}
                          onDismiss={() => setFormError(null)}
                        />
                      )}

                      <FormField
                        htmlFor="payment-amount"
                        label="Số tiền thu (đ)"
                        required
                        hint="Nhập số nguyên đồng (ví dụ: 700000 hoặc 700.000). Tổng đã thu không vượt số phải thu."
                        error={fieldErrors.amount}
                      >
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <TextInput
                            id="payment-amount"
                            inputMode="numeric"
                            value={rawAmount}
                            onChange={(e) => {
                              setRawAmount(e.target.value);
                              if (fieldErrors.amount) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  amount: undefined,
                                }));
                              }
                            }}
                            placeholder={`Tối đa ${formatAmountDigits(currentBalance)}`}
                            hasError={Boolean(fieldErrors.amount)}
                          />
                          <Button
                            variant="secondary"
                            className="shrink-0"
                            onClick={() => {
                              setRawAmount(formatAmountDigits(currentBalance));
                              setFieldErrors((prev) => ({
                                ...prev,
                                amount: undefined,
                              }));
                            }}
                          >
                            Thu đủ ({formatVnd(currentBalance)})
                          </Button>
                        </div>
                      </FormField>

                      <FormField
                        htmlFor="payment-method"
                        label="Phương thức thanh toán"
                        required
                        error={fieldErrors.method}
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {[
                            {
                              value: 'cash' as PaymentMethod,
                              label: 'Tiền mặt',
                              Icon: Banknote,
                            },
                            {
                              value: 'bank_transfer' as PaymentMethod,
                              label: 'Chuyển khoản',
                              Icon: CreditCard,
                            },
                          ].map((opt) => {
                            const active = method === opt.value;
                            const Icon = opt.Icon;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => setMethod(opt.value)}
                                aria-pressed={active}
                                className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition-all ${
                                  active
                                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] ring-2 ring-[var(--primary)]/15'
                                    : 'border-[var(--border)] bg-white/75 text-[var(--foreground)]/80 hover:bg-white'
                                }`}
                              >
                                <Icon className="h-4 w-4 shrink-0" />
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                        <SelectInput
                          id="payment-method"
                          value={method}
                          onChange={(e) =>
                            setMethod(e.target.value as PaymentMethod)
                          }
                          className="sr-only"
                          aria-label="Phương thức thanh toán"
                        >
                          <option value="cash">Tiền mặt</option>
                          <option value="bank_transfer">Chuyển khoản</option>
                        </SelectInput>
                      </FormField>

                      <FormField
                        htmlFor="payment-note"
                        label="Ghi chú (tùy chọn)"
                        hint={`Tối đa ${MAX_PAYMENT_NOTE_LENGTH} ký tự (ví dụ: Thu đợt 1).`}
                        error={fieldErrors.note}
                      >
                        <TextareaInput
                          id="payment-note"
                          rows={2}
                          maxLength={MAX_PAYMENT_NOTE_LENGTH + 20}
                          value={note}
                          onChange={(e) => {
                            setNote(e.target.value);
                            if (fieldErrors.note) {
                              setFieldErrors((prev) => ({
                                ...prev,
                                note: undefined,
                              }));
                            }
                          }}
                          placeholder="Ví dụ: Thu học phí đợt 1 tại quầy"
                          hasError={Boolean(fieldErrors.note)}
                        />
                      </FormField>

                      {liveDraftPreview && liveDraftPreview.valid && (
                        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#1f3a68]/20 bg-[#1f3a68]/10 px-4 py-3 text-sm">
                          <span className="font-semibold text-[var(--primary)]">
                            Dự kiến còn nợ lớp này sau khi thu
                          </span>
                          <span className="shrink-0 whitespace-nowrap text-base font-extrabold tabular-nums text-[var(--primary)]">
                            {formatVnd(liveDraftPreview.projectedBalance)}
                          </span>
                        </div>
                      )}

                      <div className="flex items-start gap-2 rounded-2xl border border-[#b07708]/25 bg-[#b07708]/12 px-3.5 py-2.5 text-xs text-[#694204]">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning-text)]" />
                        <span>
                          Phiếu thu đã lập không thể sửa hoặc xóa (BR12). Vui
                          lòng kiểm tra kỹ số tiền trước khi xác nhận.
                        </span>
                      </div>

                      <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] pt-4 sm:flex-row sm:justify-end">
                        <Button
                          variant="secondary"
                          onClick={handleBackToStudentEnrollments}
                        >
                          Hủy
                        </Button>
                        <Button type="submit">Kiểm tra khoản thu</Button>
                      </div>
                    </form>
                  )}

                  {/* Bước xác nhận thu học phí (Figma 39:415) */}
                  {subState === 'confirm' && pendingSubmit && (
                    <div className="space-y-4 border-t border-[var(--border)] pt-5">
                      <div>
                        <h4 className="text-base font-extrabold tracking-[-0.015em] text-[var(--foreground)]">
                          Xác nhận thu học phí
                        </h4>
                        <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
                          Kiểm tra lại học viên, lớp học và số tiền trước khi
                          ghi phiếu thu chính thức.
                        </p>
                      </div>

                      <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4 text-sm">
                        <div className="flex items-center justify-between gap-3 py-3">
                          <dt className="text-[var(--muted-foreground)]">Phương thức</dt>
                          <dd className="font-semibold text-[var(--foreground)]">
                            {PAYMENT_METHOD_LABELS[pendingSubmit.method]}
                          </dd>
                        </div>
                        <div className="flex items-start justify-between gap-3 py-3">
                          <dt className="shrink-0 text-[var(--muted-foreground)]">Ghi chú</dt>
                          <dd className="min-w-0 break-words text-right font-medium text-[var(--foreground)]/85">
                            {pendingSubmit.note ?? 'Không có ghi chú'}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-3">
                          <dt className="font-semibold text-[var(--foreground)]">
                            Thu lần này
                          </dt>
                          <dd className="whitespace-nowrap text-lg font-extrabold tabular-nums text-[var(--primary)]">
                            {formatVnd(pendingSubmit.amount)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-3">
                          <dt className="font-semibold text-[var(--foreground)]">
                            Dự kiến còn nợ lớp này
                          </dt>
                          <dd className="shrink-0 whitespace-nowrap text-base font-extrabold tabular-nums text-[var(--foreground)]">
                            {formatVnd(
                              Math.max(
                                0,
                                currentBalance - pendingSubmit.amount
                              )
                            )}
                          </dd>
                        </div>
                      </dl>

                      <div className="flex items-start gap-2 rounded-2xl border border-[#b07708]/25 bg-[#b07708]/12 px-3.5 py-2.5 text-xs text-[#694204]">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning-text)]" />
                        <span>
                          Phiếu đã lập không thể sửa hoặc xóa (BR12). Giao dịch
                          được ghi nguyên tử trong cơ sở dữ liệu (BR13).
                        </span>
                      </div>

                      <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] pt-4 sm:flex-row sm:justify-end">
                        <Button
                          variant="secondary"
                          disabled={submitting}
                          onClick={() => setSubState('form')}
                        >
                          Sửa khoản thu
                        </Button>
                        <Button
                          loading={submitting}
                          loadingText="Đang ghi phiếu thu..."
                          onClick={() => void handleConfirmSubmit()}
                        >
                          Xác nhận thu {formatVnd(pendingSubmit.amount)}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Lịch sử các phiếu thu trước đó của đăng ký này */}
              <div className="glass-content rounded-3xl p-5 print:hidden">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h4 className="text-sm font-extrabold text-[var(--foreground)]">
                    Lịch sử phiếu thu của đăng ký này
                  </h4>
                  <span className="text-xs tabular-nums text-[var(--muted-foreground)]">
                    {historyPayments.length} phiếu
                  </span>
                </div>

                {historyLoading ? (
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Đang tải lịch sử phiếu thu...
                  </p>
                ) : historyPayments.length === 0 ? (
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Chưa có phiếu thu nào cho đăng ký này.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)]/70">
                    {historyPayments.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/payments?id=${item.id}`}
                            className="font-mono text-xs font-semibold text-[var(--primary)] hover:underline"
                          >
                            {formatPaymentCode(item.id)}
                          </Link>
                          <span className="text-xs tabular-nums text-[var(--muted-foreground)]">
                            {formatDateVi(item.paid_at)} ·{' '}
                            {formatTimeVi(item.paid_at)}
                          </span>
                          <Badge
                            variant={PAYMENT_METHOD_BADGE_VARIANTS[item.method]}
                          >
                            {PAYMENT_METHOD_LABELS[item.method]}
                          </Badge>
                          {item.note && (
                            <span className="min-w-0 break-words text-xs text-[var(--muted-foreground)]">
                              — {item.note}
                            </span>
                          )}
                        </div>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
                          {formatVnd(item.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingLeaveAction)}
        title="Rời biểu mẫu đang nhập?"
        description="Số tiền hoặc ghi chú bạn vừa nhập chưa được ghi nhận thành phiếu thu. Nếu rời khỏi đây, dữ liệu đang nhập sẽ bị xóa."
        confirmLabel="Rời biểu mẫu"
        cancelLabel="Ở lại"
        variant="danger"
        onConfirm={() => {
          const action = pendingLeaveAction;
          setPendingLeaveAction(null);
          action?.();
        }}
        onCancel={() => setPendingLeaveAction(null)}
      />
    </div>
  );
}
