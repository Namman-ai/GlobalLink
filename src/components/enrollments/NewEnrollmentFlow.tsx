'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useDashboardSession } from '@/components/layout/DashboardShell';
import { GuardianForm } from '@/components/students/GuardianForm';
import { StudentForm } from '@/components/students/StudentForm';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  LoadingState,
  TextInput,
} from '@/components/ui';
import type { ClassDetail, ClassListItem } from '@/services/classes.service';
import type { EnrollmentListItem } from '@/services/enrollments.service';
import type {
  StudentDetail,
  StudentListItem,
} from '@/services/students.service';
import type { PaginatedResult } from '@/types/api';
import type { Enrollment } from '@/types/database';
import {
  calculateFeePreview,
  classifySubmitError,
  evaluateEnrollmentEligibility,
} from './enrollment-flow';
import {
  CLASS_STATUS_BADGE_VARIANTS,
  CLASS_STATUS_LABELS,
  formatDateVi,
  formatEnrollmentCode,
  formatTodayVietnam,
  formatVnd,
  readApiResponse,
} from './format';

export interface NewEnrollmentFlowProps {
  initialStudentId?: string;
  initialClassId?: string;
}

type OverlayMode = 'none' | 'createStudent' | 'addGuardian';

type SubmitPhase =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'class_full_race'; message: string }
  | { kind: 'uncertain'; message: string }
  | { kind: 'reconciling' }
  | { kind: 'reconcile_not_found' }
  | { kind: 'reconciled_found'; enrollment: EnrollmentListItem }
  | { kind: 'error'; message: string }
  | { kind: 'success'; enrollment: Enrollment };

const QUICK_DISCOUNTS = ['0', '5', '10', '20', '50'] as const;
const SUBMIT_TIMEOUT_MS = 15_000;

export function NewEnrollmentFlow({
  initialStudentId,
  initialClassId,
}: NewEnrollmentFlowProps) {
  const router = useRouter();
  const session = useDashboardSession();
  const isAdvisor = session.role === 'advisor';

  const entryOrigin = initialStudentId
    ? 'student'
    : initialClassId
      ? 'class'
      : 'standalone';

  const backHref =
    entryOrigin === 'class'
      ? '/classes'
      : entryOrigin === 'student'
        ? '/students'
        : '/enrollments';

  const [initialLoading, setInitialLoading] = useState(
    isAdvisor && Boolean(initialStudentId || initialClassId)
  );
  const [initialError, setInitialError] = useState<string | null>(null);

  const [selectedStudent, setSelectedStudent] = useState<StudentDetail | null>(
    null
  );
  const [selectedClass, setSelectedClass] = useState<ClassDetail | null>(null);
  const [previousKnownFee, setPreviousKnownFee] = useState<number | null>(null);

  const [overlayMode, setOverlayMode] = useState<OverlayMode>('none');
  const [subActionError, setSubActionError] = useState<string | null>(null);

  // Tìm kiếm học viên
  const [studentSearch, setStudentSearch] = useState('');
  const [debouncedStudentSearch, setDebouncedStudentSearch] = useState('');
  const [studentResults, setStudentResults] = useState<StudentListItem[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsError, setStudentsError] = useState<string | null>(null);
  const [selectingStudentId, setSelectingStudentId] = useState<string | null>(
    null
  );
  const [classEnrollmentByStudentId, setClassEnrollmentByStudentId] = useState<{
    classId: string;
    map: Record<string, string>;
  } | null>(null);

  // Tìm kiếm lớp học
  const [classSearch, setClassSearch] = useState('');
  const [debouncedClassSearch, setDebouncedClassSearch] = useState('');
  const [onlyEnrolling, setOnlyEnrolling] = useState(true);
  const [classResults, setClassResults] = useState<ClassListItem[]>([]);
  const [classesLoading, setClassesLoading] = useState(false);
  const [classesError, setClassesError] = useState<string | null>(null);
  const [selectingClassId, setSelectingClassId] = useState<string | null>(null);

  // Học phí & xác nhận
  const [discountInput, setDiscountInput] = useState('0');
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmLeaveTarget, setConfirmLeaveTarget] = useState<string | null>(
    null
  );
  const [submitPhase, setSubmitPhase] = useState<SubmitPhase>({ kind: 'idle' });
  const [copiedSuccessId, setCopiedSuccessId] = useState(false);

  const todayLabel = useMemo(() => formatTodayVietnam(), []);

  // Nạp dữ liệu khởi tạo nếu đi từ hồ sơ học viên hoặc chi tiết lớp
  const loadInitialContext = useCallback(async () => {
    if (!initialStudentId && !initialClassId) {
      setInitialLoading(false);
      return;
    }

    setInitialLoading(true);
    setInitialError(null);
    try {
      const [studentRes, classRes] = await Promise.all([
        initialStudentId
          ? fetch(`/api/students/${initialStudentId}`).then((res) =>
              readApiResponse<StudentDetail>(res)
            )
          : Promise.resolve(null),
        initialClassId
          ? fetch(`/api/classes/${initialClassId}`).then((res) =>
              readApiResponse<ClassDetail>(res)
            )
          : Promise.resolve(null),
      ]);

      if (studentRes && !studentRes.ok) {
        setInitialError(studentRes.error.message);
        return;
      }
      if (classRes && !classRes.ok) {
        setInitialError(classRes.error.message);
        return;
      }

      if (studentRes?.ok) {
        setSelectedStudent(studentRes.data);
      }
      if (classRes?.ok) {
        setSelectedClass(classRes.data);
      }
    } catch {
      setInitialError('Không thể tải thông tin khởi tạo cho biểu mẫu đăng ký.');
    } finally {
      setInitialLoading(false);
    }
  }, [initialStudentId, initialClassId]);

  useEffect(() => {
    if (!isAdvisor) {
      return;
    }
    void Promise.resolve().then(() => loadInitialContext());
  }, [isAdvisor, loadInitialContext]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedStudentSearch(studentSearch);
    }, 250);
    return () => clearTimeout(timer);
  }, [studentSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedClassSearch(classSearch);
    }, 250);
    return () => clearTimeout(timer);
  }, [classSearch]);

  // Nạp danh sách học viên đã đăng ký của lớp hiện tại (để cảnh báo trùng ngay khi tìm học viên)
  useEffect(() => {
    if (!isAdvisor || !selectedClass) {
      return;
    }

    const targetClassId = selectedClass.id;
    let active = true;
    fetch(`/api/enrollments?class_id=${targetClassId}&page=1&pageSize=100`)
      .then((res) => readApiResponse<PaginatedResult<EnrollmentListItem>>(res))
      .then((res) => {
        if (!active || !res.ok) {
          return;
        }
        const map: Record<string, string> = {};
        for (const item of res.data.items) {
          map[item.student_id] = item.id;
        }
        setClassEnrollmentByStudentId({ classId: targetClassId, map });
      })
      .catch(() => {
        // Không làm gián đoạn tìm học viên nếu không tải được danh sách đối chiếu
      });

    return () => {
      active = false;
    };
  }, [isAdvisor, selectedClass]);

  // Tìm kiếm học viên khi chưa chọn học viên
  const fetchStudentSearchResults = useCallback(async () => {
    if (!isAdvisor || selectedStudent || overlayMode !== 'none') {
      return;
    }
    setStudentsLoading(true);
    setStudentsError(null);
    try {
      const params = new URLSearchParams({
        page: '1',
        pageSize: '10',
      });
      if (debouncedStudentSearch.trim()) {
        params.set('search', debouncedStudentSearch.trim());
      }
      const res = await fetch(`/api/students?${params.toString()}`);
      const parsed = await readApiResponse<PaginatedResult<StudentListItem>>(res);
      if (!parsed.ok) {
        setStudentsError(parsed.error.message);
        return;
      }
      setStudentResults(parsed.data.items);
    } catch {
      setStudentsError('Không thể tìm kiếm học viên. Vui lòng thử lại.');
    } finally {
      setStudentsLoading(false);
    }
  }, [isAdvisor, selectedStudent, overlayMode, debouncedStudentSearch]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchStudentSearchResults());
  }, [fetchStudentSearchResults]);

  // Tìm kiếm lớp học khi đã có học viên nhưng chưa chọn lớp
  const fetchClassSearchResults = useCallback(async () => {
    if (!isAdvisor || !selectedStudent || selectedClass || overlayMode !== 'none') {
      return;
    }
    setClassesLoading(true);
    setClassesError(null);
    try {
      const params = new URLSearchParams({
        page: '1',
        pageSize: '20',
      });
      if (debouncedClassSearch.trim()) {
        params.set('search', debouncedClassSearch.trim());
      }
      if (onlyEnrolling) {
        params.set('status', 'enrolling');
      }
      const res = await fetch(`/api/classes?${params.toString()}`);
      const parsed = await readApiResponse<PaginatedResult<ClassListItem>>(res);
      if (!parsed.ok) {
        setClassesError(parsed.error.message);
        return;
      }
      setClassResults(parsed.data.items);
    } catch {
      setClassesError('Không thể tải danh sách lớp học. Vui lòng thử lại.');
    } finally {
      setClassesLoading(false);
    }
  }, [
    isAdvisor,
    selectedStudent,
    selectedClass,
    overlayMode,
    debouncedClassSearch,
    onlyEnrolling,
  ]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchClassSearchResults());
  }, [fetchClassSearchResults]);

  const isDirty =
    Boolean(selectedStudent || selectedClass || discountInput.trim() !== '0') &&
    submitPhase.kind !== 'success' &&
    submitPhase.kind !== 'reconciled_found';

  useEffect(() => {
    if (!isDirty || submitPhase.kind === 'submitting') {
      return;
    }
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, submitPhase.kind]);

  async function selectStudentById(studentId: string) {
    setSelectingStudentId(studentId);
    setSubActionError(null);
    try {
      const res = await fetch(`/api/students/${studentId}`);
      const parsed = await readApiResponse<StudentDetail>(res);
      if (!parsed.ok) {
        setSubActionError(parsed.error.message);
        return;
      }
      setSelectedStudent(parsed.data);
      setSubmitPhase({ kind: 'idle' });
    } catch {
      setSubActionError('Không thể tải chi tiết học viên. Vui lòng thử lại.');
    } finally {
      setSelectingStudentId(null);
    }
  }

  async function selectClassById(classId: string) {
    setSelectingClassId(classId);
    setSubActionError(null);
    try {
      const res = await fetch(`/api/classes/${classId}`);
      const parsed = await readApiResponse<ClassDetail>(res);
      if (!parsed.ok) {
        setSubActionError(parsed.error.message);
        return;
      }
      setPreviousKnownFee(null);
      setSelectedClass(parsed.data);
      setSubmitPhase({ kind: 'idle' });
    } catch {
      setSubActionError('Không thể tải chi tiết lớp học. Vui lòng thử lại.');
    } finally {
      setSelectingClassId(null);
    }
  }

  const refreshSelectedClass = useCallback(
    async (classId: string, compareOldFee: boolean) => {
      try {
        const res = await fetch(`/api/classes/${classId}`);
        const parsed = await readApiResponse<ClassDetail>(res);
        if (parsed.ok) {
          if (
            compareOldFee &&
            selectedClass &&
            selectedClass.course_list_price !== parsed.data.course_list_price
          ) {
            setPreviousKnownFee(selectedClass.course_list_price);
          }
          setSelectedClass(parsed.data);
        }
      } catch {
        // Bỏ qua nếu làm mới lớp thất bại
      }
    },
    [selectedClass]
  );

  const refreshSelectedStudent = useCallback(async (studentId: string) => {
    const res = await fetch(`/api/students/${studentId}`);
    const parsed = await readApiResponse<StudentDetail>(res);
    if (parsed.ok) {
      setSelectedStudent(parsed.data);
    }
  }, []);

  function requestLeaveTo(destination: string) {
    if (submitPhase.kind === 'submitting' || submitPhase.kind === 'reconciling') {
      return;
    }
    if (isDirty) {
      setConfirmLeaveTarget(destination);
      return;
    }
    router.push(destination);
  }

  // Tính học phí & điều kiện đăng ký
  const appliedFee = selectedClass?.course_list_price ?? 0;
  const feePreview = useMemo(
    () => calculateFeePreview(appliedFee, discountInput),
    [appliedFee, discountInput]
  );

  const existingEnrollmentId = useMemo(() => {
    if (!selectedStudent || !selectedClass) {
      return null;
    }
    const fromStudent = selectedStudent.enrollments.find(
      (enr) => enr.class_id === selectedClass.id
    );
    if (fromStudent) {
      return fromStudent.id;
    }
    const fromClassMap =
      classEnrollmentByStudentId?.classId === selectedClass.id
        ? classEnrollmentByStudentId.map[selectedStudent.id]
        : undefined;
    if (fromClassMap) {
      return fromClassMap;
    }
    const fromClassDetail = selectedClass.enrollments?.find(
      (enr) => enr.student_id === selectedStudent.id
    );
    return fromClassDetail?.id ?? null;
  }, [selectedStudent, selectedClass, classEnrollmentByStudentId]);

  const eligibility = useMemo(() => {
    if (!selectedStudent || !selectedClass) {
      return null;
    }
    return evaluateEnrollmentEligibility({
      student: selectedStudent,
      classItem: selectedClass,
      existingEnrollmentId,
    });
  }, [selectedStudent, selectedClass, existingEnrollmentId]);

  const studentExistingEnrollmentByClassId = useMemo(() => {
    const map = new Map<string, string>();
    if (!selectedStudent) {
      return map;
    }
    for (const enr of selectedStudent.enrollments) {
      map.set(enr.class_id, enr.id);
    }
    return map;
  }, [selectedStudent]);

  async function handleConfirmSubmit() {
    if (!selectedStudent || !selectedClass || !feePreview.valid || feePreview.discountPercent === null) {
      return;
    }

    setConfirmSubmitOpen(false);
    setSubmitPhase({ kind: 'submitting' });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS);

    try {
      const response = await fetch('/api/enrollments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: selectedStudent.id,
          class_id: selectedClass.id,
          discount_percent: feePreview.discountPercent,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const parsed = await readApiResponse<Enrollment>(response);
      if (parsed.ok) {
        await refreshSelectedClass(selectedClass.id, false);
        setSubmitPhase({ kind: 'success', enrollment: parsed.data });
        return;
      }

      const kind = classifySubmitError({
        code: parsed.error.code,
        status: parsed.error.status,
      });

      if (kind === 'class_full_race') {
        await refreshSelectedClass(selectedClass.id, false);
        setSubmitPhase({
          kind: 'class_full_race',
          message: `Chưa tạo đăng ký cho ${selectedStudent.full_name}. Bạn có thể chọn lớp khác mà vẫn giữ hồ sơ này.`,
        });
        return;
      }

      if (kind === 'duplicate') {
        await refreshSelectedStudent(selectedStudent.id);
        setSubmitPhase({
          kind: 'error',
          message: parsed.error.message,
        });
        return;
      }

      if (kind === 'class_not_enrolling') {
        await refreshSelectedClass(selectedClass.id, false);
        setSubmitPhase({
          kind: 'error',
          message: parsed.error.message,
        });
        return;
      }

      if (kind === 'guardian_required') {
        await refreshSelectedStudent(selectedStudent.id);
        setSubmitPhase({
          kind: 'error',
          message: parsed.error.message,
        });
        return;
      }

      if (kind === 'uncertain_reconcile') {
        setSubmitPhase({
          kind: 'uncertain',
          message: `Kết nối hoặc máy chủ gặp sự cố khi lưu. Hãy kiểm tra đăng ký của ${selectedStudent.student_code} tại ${selectedClass.code} trước khi gửi lại.`,
        });
        return;
      }

      setSubmitPhase({ kind: 'error', message: parsed.error.message });
    } catch {
      clearTimeout(timeoutId);
      setSubmitPhase({
        kind: 'uncertain',
        message: `Kết nối bị gián đoạn khi lưu. Hãy kiểm tra đăng ký của ${selectedStudent.student_code} tại ${selectedClass.code} trước khi gửi lại.`,
      });
    }
  }

  async function handleReconcileEnrollment() {
    if (!selectedStudent || !selectedClass) {
      return;
    }

    setSubmitPhase({ kind: 'reconciling' });
    try {
      const res = await fetch(
        `/api/enrollments?student_id=${selectedStudent.id}&class_id=${selectedClass.id}&page=1&pageSize=1`
      );
      const parsed = await readApiResponse<PaginatedResult<EnrollmentListItem>>(res);
      if (!parsed.ok) {
        setSubmitPhase({
          kind: 'uncertain',
          message:
            'Chưa xác định được kết quả từ máy chủ. Vui lòng kiểm tra lại.',
        });
        return;
      }

      const found = parsed.data.items[0];
      if (found) {
        await refreshSelectedClass(selectedClass.id, false);
        setSubmitPhase({ kind: 'reconciled_found', enrollment: found });
        return;
      }

      await refreshSelectedClass(selectedClass.id, true);
      setSubmitPhase({ kind: 'reconcile_not_found' });
    } catch {
      setSubmitPhase({
        kind: 'uncertain',
        message:
          'Không thể đối chiếu lúc này do kết nối gián đoạn. Vui lòng thử kiểm tra lại.',
      });
    }
  }

  async function handleCopyId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedSuccessId(true);
      setTimeout(() => setCopiedSuccessId(false), 2000);
    } catch {
      setCopiedSuccessId(false);
    }
  }

  function handleResetForAnother() {
    setSelectedStudent(null);
    setSelectedClass(null);
    setPreviousKnownFee(null);
    setDiscountInput('0');
    setSubmitPhase({ kind: 'idle' });
    setCopiedSuccessId(false);
  }

  if (!isAdvisor) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <AlertBanner
          variant="error"
          title="Không có quyền lập đăng ký lớp"
          message="Chỉ Nhân viên tư vấn đang hoạt động mới được tạo đăng ký lớp học mới."
        />
        <Link
          href="/enrollments"
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-white/75 px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Về danh sách đăng ký</span>
        </Link>
      </div>
    );
  }

  if (initialLoading) {
    return (
      <div className="mx-auto max-w-3xl">
        <LoadingState label="Đang chuẩn bị thông tin đăng ký lớp..." />
      </div>
    );
  }

  if (initialError) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <AlertBanner
          variant="error"
          title="Không thể mở biểu mẫu đăng ký"
          message={initialError}
          onRetry={() => void loadInitialContext()}
        />
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại</span>
        </Link>
      </div>
    );
  }

  if (overlayMode === 'createStudent') {
    return (
      <StudentForm
        mode="create"
        onCancel={() => setOverlayMode('none')}
        onSaved={async (student) => {
          setOverlayMode('none');
          await selectStudentById(student.id);
        }}
      />
    );
  }

  if (overlayMode === 'addGuardian' && selectedStudent) {
    return (
      <GuardianForm
        mode="create"
        student={selectedStudent}
        onCancel={() => setOverlayMode('none')}
        onSaved={async () => {
          setOverlayMode('none');
          await refreshSelectedStudent(selectedStudent.id);
          setSubmitPhase({ kind: 'idle' });
        }}
      />
    );
  }

  // Màn hình thành công hoặc đối chiếu thấy đã ghi
  if (submitPhase.kind === 'success') {
    const enr = submitPhase.enrollment;
    const discountAmount = Math.max(0, enr.applied_fee - enr.amount_due);

    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>
            {entryOrigin === 'class' && selectedClass
              ? `Về lớp ${selectedClass.code}`
              : entryOrigin === 'student'
                ? 'Về hồ sơ học viên'
                : 'Về danh sách đăng ký'}
          </span>
        </Link>

        <div className="glass-content glass-lift space-y-6 rounded-3xl p-6 sm:p-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#1f6e59]/12 px-3 py-1 text-xs font-semibold text-[var(--success)]">
                <CheckCircle2 className="h-4 w-4" />
                <span>Đã ghi nhận vào hệ thống</span>
              </div>
              <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
                Đăng ký thành công
              </h2>
              <p className="text-sm text-[var(--muted-foreground)]">
                <span className="font-mono font-semibold text-[var(--foreground)]">
                  {formatEnrollmentCode(enr.id)}
                </span>{' '}
                · Ngày đăng ký {formatDateVi(enr.created_at)}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyId(enr.id)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary)] underline-offset-4 hover:text-[var(--primary-hover)] hover:underline"
              >
                {copiedSuccessId ? (
                  <>
                    <Check className="h-4 w-4 text-[var(--success)]" />
                    <span className="text-[var(--success)]">
                      Đã sao chép mã đăng ký
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Sao chép mã đăng ký</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {selectedStudent && (
            <div className="border-t border-[var(--border)] pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Học viên
              </h3>
              <p className="mt-1 text-base font-bold text-[var(--foreground)]">
                {selectedStudent.student_code} · {selectedStudent.full_name}
              </p>
              <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
                Sinh {formatDateVi(selectedStudent.date_of_birth)} ·{' '}
                {selectedStudent.age} tuổi
                {selectedStudent.guardians.some((g) => g.is_active)
                  ? ` · Giám hộ: ${selectedStudent.guardians
                      .filter((g) => g.is_active)
                      .map((g) => g.full_name)
                      .join(', ')}`
                  : ''}
              </p>
            </div>
          )}

          {selectedClass && (
            <div className="border-t border-[var(--border)] pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                Lớp học
              </h3>
              <p className="mt-1 text-base font-bold text-[var(--foreground)]">
                {selectedClass.code} · {selectedClass.course_name}
              </p>
              <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
                Khai giảng {formatDateVi(selectedClass.start_date)}
                {selectedClass.schedule_text
                  ? ` · ${selectedClass.schedule_text}`
                  : ''}
                {` · Sĩ số ${selectedClass.enrolled_count}/${selectedClass.max_students}`}
              </p>
            </div>
          )}

          <dl className="glass-decorative divide-y divide-[var(--border)]/70 rounded-2xl px-4">
            <div className="flex items-center justify-between gap-3 py-3 text-sm">
              <dt className="text-[var(--muted-foreground)]">Học phí áp dụng</dt>
              <dd className="whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
                {formatVnd(enr.applied_fee)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3 text-sm">
              <dt className="text-[var(--muted-foreground)]">Mức giảm</dt>
              <dd className="whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
                {enr.discount_percent}%
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3 text-sm">
              <dt className="text-[var(--muted-foreground)]">Tiền giảm</dt>
              <dd className="whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
                {discountAmount > 0 ? `− ${formatVnd(discountAmount)}` : '0 đ'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3 text-sm">
              <dt className="font-semibold text-[var(--foreground)]">Số phải thu</dt>
              <dd className="whitespace-nowrap text-base font-extrabold tabular-nums text-[var(--foreground)]">
                {formatVnd(enr.amount_due)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <Button variant="secondary" onClick={handleResetForAnother}>
              Đăng ký thêm lượt khác
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/enrollments?id=${enr.id}`}
                className="inline-flex h-10 items-center justify-center rounded-full border border-[var(--border)] bg-white/75 px-4 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
              >
                Xem chi tiết đăng ký
              </Link>
              <Link
                href={`/balances?enrollment_id=${enr.id}&student_id=${enr.student_id}`}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--primary)] px-4 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-colors hover:bg-[var(--primary-hover)]"
              >
                <span>Xem công nợ</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (submitPhase.kind === 'reconciled_found') {
    const found = submitPhase.enrollment;
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại</span>
        </Link>

        <div className="glass-content glass-lift space-y-5 rounded-3xl p-6 sm:p-7">
          <AlertBanner
            variant="success"
            title={`Đã tìm thấy ${formatEnrollmentCode(found.id)}`}
            message={`${found.student_code} đã đăng ký lớp ${found.class_code}. Số phải thu là ${formatVnd(found.amount_due)}${found.discount_percent > 0 ? ` sau khi giảm ${found.discount_percent}%` : ''}. Không cần đăng ký lại.`}
          />
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/enrollments?id=${found.id}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--primary)] px-4 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-colors hover:bg-[var(--primary-hover)]"
            >
              <span>Xem đăng ký {formatEnrollmentCode(found.id)}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Button variant="secondary" onClick={handleResetForAnother}>
              Đăng ký lượt khác
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const isBusySubmitting =
    submitPhase.kind === 'submitting' || submitPhase.kind === 'reconciling';
  const currentStep = !selectedStudent ? 1 : !selectedClass ? 2 : 3;

  const backLabel =
    entryOrigin === 'class' && selectedClass
      ? `Về lớp ${selectedClass.code}`
      : entryOrigin === 'student'
        ? 'Về hồ sơ học viên'
        : 'Về danh sách đăng ký';

  const studentCard = selectedStudent && (
    <div className="glass-decorative space-y-1.5 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          Học viên
        </span>
        {!isBusySubmitting && (
          <button
            type="button"
            onClick={() => {
              setSelectedStudent(null);
              setSubmitPhase({ kind: 'idle' });
            }}
            className="text-xs font-semibold text-[var(--primary)] hover:text-[var(--primary-hover)] hover:underline"
          >
            Đổi học viên
          </button>
        )}
      </div>
      <p className="text-base font-bold text-[var(--foreground)]">
        {selectedStudent.student_code} · {selectedStudent.full_name}
      </p>
      <p className="text-sm text-[var(--muted-foreground)]">
        Sinh {formatDateVi(selectedStudent.date_of_birth)} ·{' '}
        {selectedStudent.age} tuổi
        {selectedStudent.guardians.some((g) => g.is_active)
          ? ` · Giám hộ: ${selectedStudent.guardians
              .filter((g) => g.is_active)
              .map((g) => g.full_name)
              .join(', ')}`
          : ''}
      </p>
    </div>
  );

  const classCard = selectedClass && (
    <div className="glass-decorative space-y-1.5 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          Lớp học
        </span>
        {!isBusySubmitting && (
          <button
            type="button"
            onClick={() => {
              setSelectedClass(null);
              setPreviousKnownFee(null);
              setSubmitPhase({ kind: 'idle' });
            }}
            className="text-xs font-semibold text-[var(--primary)] hover:text-[var(--primary-hover)] hover:underline"
          >
            Đổi lớp
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-base font-bold text-[var(--foreground)]">
          {selectedClass.code} · {selectedClass.course_name}
        </p>
        <Badge variant={CLASS_STATUS_BADGE_VARIANTS[selectedClass.status]}>
          {CLASS_STATUS_LABELS[selectedClass.status]}
        </Badge>
      </div>
      <p className="text-sm text-[var(--muted-foreground)]">
        Khai giảng {formatDateVi(selectedClass.start_date)}
        {selectedClass.schedule_text ? ` · ${selectedClass.schedule_text}` : ''}
      </p>
      <p className="text-sm text-[var(--muted-foreground)] tabular-nums">
        Sĩ số {selectedClass.enrolled_count}/{selectedClass.max_students} ·{' '}
        {selectedClass.remaining_seats > 0 ? (
          <span className="font-semibold text-[var(--success)]">
            Còn {selectedClass.remaining_seats} chỗ
          </span>
        ) : (
          <span className="font-semibold text-[var(--warning-text)]">Hết chỗ</span>
        )}
      </p>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <button
        type="button"
        onClick={() => requestLeaveTo(backHref)}
        disabled={isBusySubmitting}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-white/60 hover:text-[var(--foreground)] disabled:opacity-50"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{backLabel}</span>
      </button>

      <div className="glass-content space-y-6 rounded-3xl p-6 sm:p-7">
        <div className="space-y-1">
          <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[var(--foreground)] sm:text-2xl">
            Đăng ký lớp học
          </h2>
          <p className="text-sm text-[var(--muted-foreground)]">
            Ngày đăng ký {todayLabel}
          </p>
        </div>

        {/* Thanh tiến trình 3 bước */}
        <ol className="grid grid-cols-1 gap-2 border-y border-[var(--border)] py-3 text-xs font-medium sm:grid-cols-3">
          {[
            { step: 1, label: '1. Chọn học viên', done: Boolean(selectedStudent) },
            { step: 2, label: '2. Chọn lớp học', done: Boolean(selectedClass) },
            { step: 3, label: '3. Xác nhận', done: false },
          ].map((item) => {
            const isActive = currentStep === item.step;
            return (
              <li
                key={item.step}
                className={`flex items-center justify-center rounded-xl px-2 py-2 text-center ${
                  isActive
                    ? 'border border-[#1f3a68]/20 bg-[#1f3a68]/10 font-semibold text-[var(--primary)]'
                    : item.done
                      ? 'bg-[#1f6e59]/12 font-semibold text-[var(--success)]'
                      : 'bg-white/45 text-[var(--muted-foreground)]'
                }`}
              >
                {item.label}
              </li>
            );
          })}
        </ol>

        {subActionError && (
          <AlertBanner
            variant="error"
            title="Không thể chọn dữ liệu"
            message={subActionError}
            onDismiss={() => setSubActionError(null)}
          />
        )}

        {/* Thứ tự hiển thị ngữ cảnh bám Figma M06 */}
        {entryOrigin === 'class' ? (
          <>
            {classCard}
            {studentCard}
          </>
        ) : (
          <>
            {studentCard}
            {classCard}
          </>
        )}

        {/* BƯỚC 1: TÌM VÀ CHỌN HỌC VIÊN */}
        {!selectedStudent && (
          <div className="space-y-4 border-t border-[var(--border)] pt-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-base font-bold text-[var(--foreground)]">
                Chọn học viên
              </h3>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setOverlayMode('createStudent')}
              >
                <Plus className="h-4 w-4" />
                <span>Tạo hồ sơ học viên</span>
              </Button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <TextInput
                value={studentSearch}
                onChange={(event) => setStudentSearch(event.target.value)}
                placeholder="Tìm theo mã, tên hoặc điện thoại..."
                className="pl-10"
                aria-label="Tìm học viên theo mã, tên hoặc điện thoại"
              />
            </div>

            {studentsLoading && (
              <LoadingState label="Đang tìm kiếm học viên..." />
            )}

            {!studentsLoading && studentsError && (
              <AlertBanner
                variant="error"
                title="Không thể tìm học viên"
                message={studentsError}
                onRetry={() => void fetchStudentSearchResults()}
              />
            )}

            {!studentsLoading && !studentsError && studentResults.length === 0 && (
              <EmptyState
                title="Không tìm thấy học viên"
                description={
                  selectedClass
                    ? `Kiểm tra lại thông tin hoặc tạo hồ sơ mới để tiếp tục với lớp ${selectedClass.code}.`
                    : 'Kiểm tra lại từ khóa hoặc tạo hồ sơ học viên mới.'
                }
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setOverlayMode('createStudent')}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Tạo hồ sơ học viên</span>
                  </Button>
                }
              />
            )}

            {!studentsLoading && !studentsError && studentResults.length > 0 && (
              <ul className="glass-decorative divide-y divide-[var(--border)]/70 overflow-hidden rounded-2xl">
                {studentResults.map((student) => {
                  const duplicateId =
                    selectedClass &&
                    classEnrollmentByStudentId?.classId === selectedClass.id
                      ? classEnrollmentByStudentId.map[student.id]
                      : undefined;
                  return (
                    <li
                      key={student.id}
                      className="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-white/45 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[var(--foreground)]">
                            {student.full_name} ·{' '}
                            <span className="font-mono text-sm">
                              {student.student_code}
                            </span>
                          </span>
                          {student.needs_guardian && (
                            <Badge variant="warning">Thiếu người giám hộ</Badge>
                          )}
                          {duplicateId && (
                            <Badge variant="info">Đã đăng ký lớp này</Badge>
                          )}
                        </div>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {formatDateVi(student.date_of_birth)} ({student.age}{' '}
                          tuổi)
                          {student.phone ? ` · ${student.phone}` : ''}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {duplicateId ? (
                          <Link
                            href={`/enrollments?id=${duplicateId}`}
                            className="inline-flex h-9 items-center justify-center rounded-full border border-[var(--border)] bg-white/75 px-3.5 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
                          >
                            Xem đăng ký
                          </Link>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            loading={selectingStudentId === student.id}
                            onClick={() => void selectStudentById(student.id)}
                          >
                            Chọn
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* BƯỚC 2: TÌM VÀ CHỌN LỚP HỌC */}
        {selectedStudent && !selectedClass && (
          <div className="space-y-4 border-t border-[var(--border)] pt-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-base font-bold text-[var(--foreground)]">
                Chọn lớp học
              </h3>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--foreground)]">
                <input
                  type="checkbox"
                  checked={onlyEnrolling}
                  onChange={(event) => setOnlyEnrolling(event.target.checked)}
                  className="h-4 w-4 rounded border-[var(--input)] text-[var(--primary)] focus:ring-[var(--primary)]"
                />
                <span>Chỉ hiển thị lớp đang tuyển sinh</span>
              </label>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <TextInput
                value={classSearch}
                onChange={(event) => setClassSearch(event.target.value)}
                placeholder="Tìm theo mã lớp hoặc khóa học..."
                className="pl-10"
                aria-label="Tìm lớp theo mã lớp hoặc khóa học"
              />
            </div>

            {classesLoading && (
              <LoadingState label="Đang tải danh sách lớp học..." />
            )}

            {!classesLoading && classesError && (
              <AlertBanner
                variant="error"
                title="Không thể tải lớp học"
                message={classesError}
                onRetry={() => void fetchClassSearchResults()}
              />
            )}

            {!classesLoading && !classesError && classResults.length === 0 && (
              <EmptyState
                title="Không có lớp học phù hợp"
                description="Thử bỏ bộ lọc chỉ lớp đang tuyển sinh hoặc đổi từ khóa tìm kiếm."
              />
            )}

            {!classesLoading && !classesError && classResults.length > 0 && (
              <ul className="glass-decorative divide-y divide-[var(--border)]/70 overflow-hidden rounded-2xl">
                {classResults.map((cls) => {
                  const dupId = studentExistingEnrollmentByClassId.get(cls.id);
                  const isEnrolling = cls.status === 'enrolling';
                  const hasSeat = cls.remaining_seats > 0;

                  return (
                    <li
                      key={cls.id}
                      className="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-white/45 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[var(--foreground)]">
                            {cls.code} · {cls.course_name}
                          </span>
                          <Badge
                            variant={CLASS_STATUS_BADGE_VARIANTS[cls.status]}
                          >
                            {CLASS_STATUS_LABELS[cls.status]}
                          </Badge>
                          {isEnrolling && !hasSeat && (
                            <Badge variant="warning">Hết chỗ</Badge>
                          )}
                          {dupId && <Badge variant="info">Đã đăng ký</Badge>}
                        </div>
                        <p className="text-xs text-[var(--muted-foreground)] tabular-nums">
                          {formatDateVi(cls.start_date)}
                          {cls.schedule_text ? ` · ${cls.schedule_text}` : ''}
                          {` · `}
                          {hasSeat ? `Còn ${cls.remaining_seats} chỗ` : 'Hết chỗ'}
                          {` · Học phí ${formatVnd(cls.course_list_price)}`}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {dupId ? (
                          <Link
                            href={`/enrollments?id=${dupId}`}
                            className="inline-flex h-9 items-center justify-center rounded-full border border-[var(--border)] bg-white/75 px-3.5 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-white"
                          >
                            Xem đăng ký
                          </Link>
                        ) : isEnrolling && hasSeat ? (
                          <Button
                            variant="primary"
                            size="sm"
                            loading={selectingClassId === cls.id}
                            onClick={() => void selectClassById(cls.id)}
                          >
                            Chọn
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* BƯỚC 3: KIỂM TRA ĐIỀU KIỆN, GIẢM GIÁ & XÁC NHẬN */}
        {selectedStudent && selectedClass && eligibility && (
          <div className="space-y-5 border-t border-[var(--border)] pt-4">
            {!eligibility.eligible && (
              <AlertBanner
                variant="warning"
                title={eligibility.title}
                message={eligibility.message}
              >
                <div className="pt-2">
                  {eligibility.reason === 'DUPLICATE_ENROLLMENT' &&
                    eligibility.existingEnrollmentId && (
                      <Link
                        href={`/enrollments?id=${eligibility.existingEnrollmentId}`}
                        className="inline-flex h-9 items-center justify-center rounded-full bg-[var(--primary)] px-4 text-sm font-semibold text-white shadow-[0_8px_18px_var(--primary-soft)] transition-colors hover:bg-[var(--primary-hover)]"
                      >
                        Xem đăng ký hiện có
                      </Link>
                    )}

                  {eligibility.reason === 'GUARDIAN_REQUIRED' && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setOverlayMode('addGuardian')}
                    >
                      <Plus className="h-4 w-4" />
                      <span>Bổ sung người giám hộ</span>
                    </Button>
                  )}

                  {(eligibility.reason === 'CLASS_FULL' ||
                    eligibility.reason === 'CLASS_NOT_ENROLLING') && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSelectedClass(null);
                        setPreviousKnownFee(null);
                        setSubmitPhase({ kind: 'idle' });
                      }}
                    >
                      Chọn lớp khác
                    </Button>
                  )}
                </div>
              </AlertBanner>
            )}

            {eligibility.eligible && (
              <>
                {submitPhase.kind === 'class_full_race' && (
                  <AlertBanner
                    variant="warning"
                    title="Chỗ cuối vừa có người đăng ký"
                    message={submitPhase.message}
                  >
                    <div className="pt-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSelectedClass(null);
                          setPreviousKnownFee(null);
                          setSubmitPhase({ kind: 'idle' });
                        }}
                      >
                        Chọn lớp khác
                      </Button>
                    </div>
                  </AlertBanner>
                )}

                {submitPhase.kind === 'error' && (
                  <AlertBanner
                    variant="error"
                    title="Không thể tạo đăng ký"
                    message={submitPhase.message}
                    onDismiss={() => setSubmitPhase({ kind: 'idle' })}
                  />
                )}

                {(submitPhase.kind === 'uncertain' ||
                  submitPhase.kind === 'reconciling') && (
                  <AlertBanner
                    variant="warning"
                    title={
                      submitPhase.kind === 'reconciling'
                        ? 'Chưa có kết quả cuối cùng'
                        : 'Chưa xác định được kết quả'
                    }
                    message={
                      submitPhase.kind === 'reconciling'
                        ? `Hệ thống đang kiểm tra đăng ký của ${selectedStudent.student_code} tại ${selectedClass.code}. Không gửi lại yêu cầu khi chưa có kết quả.`
                        : submitPhase.message
                    }
                  >
                    <div className="pt-2">
                      <Button
                        variant="primary"
                        size="sm"
                        loading={submitPhase.kind === 'reconciling'}
                        loadingText="Đang đối chiếu..."
                        onClick={() => void handleReconcileEnrollment()}
                      >
                        <RefreshCw className="h-4 w-4" />
                        <span>Kiểm tra đăng ký</span>
                      </Button>
                    </div>
                  </AlertBanner>
                )}

                {submitPhase.kind === 'reconcile_not_found' && (
                  <AlertBanner
                    variant="info"
                    title="Chưa tạo đăng ký"
                    message={`Hệ thống xác nhận lần lưu trước không tạo đăng ký. Kiểm tra lại chỗ trống, học phí và mức giảm ${feePreview.discountPercent ?? 0}% trước khi xác nhận.`}
                  />
                )}

                {previousKnownFee !== null &&
                  previousKnownFee !== selectedClass.course_list_price && (
                    <AlertBanner
                      variant="warning"
                      title="Học phí đã thay đổi"
                      message={`Giá cũ ${formatVnd(previousKnownFee)} → Giá mới ${formatVnd(selectedClass.course_list_price)}. Kiểm tra số phải thu trước khi xác nhận.`}
                    />
                  )}

                {submitPhase.kind === 'submitting' && (
                  <AlertBanner
                    variant="info"
                    title="Đang lưu đăng ký…"
                    message="Vui lòng chờ kết quả trước khi thực hiện thao tác khác."
                  />
                )}

                <div className="glass-decorative space-y-4 rounded-2xl p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-[var(--muted-foreground)]">
                      Học phí áp dụng{' '}
                      <span className="text-xs text-[var(--muted-foreground)]/80">
                        (lưu cố định BR09)
                      </span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-base font-bold tabular-nums text-[var(--foreground)]">
                      {formatVnd(selectedClass.course_list_price)}
                    </span>
                  </div>

                  <FormField
                    htmlFor="enrollment-discount-input"
                    label="Mức giảm (0–50%)"
                    hint="Chỉ nhân viên tư vấn được áp dụng ưu đãi tối đa 50% (BR10)."
                    error={feePreview.error ?? undefined}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <TextInput
                          id="enrollment-discount-input"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={50}
                          step="0.5"
                          value={discountInput}
                          onChange={(event) => {
                            setDiscountInput(event.target.value);
                            if (submitPhase.kind === 'error') {
                              setSubmitPhase({ kind: 'idle' });
                            }
                          }}
                          disabled={
                            isBusySubmitting ||
                            submitPhase.kind === 'uncertain'
                          }
                          hasError={Boolean(feePreview.error)}
                          className="max-w-40"
                        />
                        <span className="text-sm font-semibold text-[var(--muted-foreground)]">
                          %
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_DISCOUNTS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            disabled={
                              isBusySubmitting ||
                              submitPhase.kind === 'uncertain'
                            }
                            onClick={() => setDiscountInput(preset)}
                            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                              discountInput.trim() === preset
                                ? 'border-[var(--primary)] bg-[#1f3a68]/12 text-[var(--primary)]'
                                : 'border-[var(--border)] bg-white/75 text-[var(--muted-foreground)] hover:bg-white hover:text-[var(--foreground)]'
                            }`}
                          >
                            {preset}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </FormField>

                  <div className="space-y-2 border-t border-[var(--border)] pt-3">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-[var(--muted-foreground)]">Tiền giảm</span>
                      <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[var(--foreground)]">
                        {feePreview.valid && feePreview.discountAmount !== null
                          ? feePreview.discountAmount > 0
                            ? `− ${formatVnd(feePreview.discountAmount)}`
                            : '0 đ'
                          : '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-base">
                      <span className="font-bold text-[var(--foreground)]">
                        Số phải thu
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-lg font-extrabold tabular-nums text-[var(--primary)]">
                        {feePreview.valid && feePreview.amountDue !== null
                          ? formatVnd(feePreview.amountDue)
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {submitPhase.kind !== 'uncertain' &&
                  submitPhase.kind !== 'reconciling' &&
                  submitPhase.kind !== 'class_full_race' && (
                    <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] pt-4 sm:flex-row sm:justify-end">
                      <Button
                        variant="secondary"
                        disabled={isBusySubmitting}
                        onClick={() => requestLeaveTo(backHref)}
                        className="w-full sm:w-auto"
                      >
                        Hủy
                      </Button>
                      <Button
                        variant="primary"
                        disabled={!feePreview.valid || isBusySubmitting}
                        loading={submitPhase.kind === 'submitting'}
                        loadingText="Đang lưu đăng ký..."
                        onClick={() => setConfirmSubmitOpen(true)}
                        className="w-full sm:w-auto"
                      >
                        {previousKnownFee !== null &&
                        previousKnownFee !== selectedClass.course_list_price
                          ? 'Đăng ký với giá mới'
                          : 'Xác nhận đăng ký'}
                      </Button>
                    </div>
                  )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Hộp thoại xác nhận đăng ký cuối cùng */}
      <ConfirmDialog
        open={confirmSubmitOpen}
        title="Xác nhận đăng ký lớp học?"
        description={
          selectedStudent && selectedClass
            ? `${selectedStudent.student_code} · ${selectedStudent.full_name} → ${selectedClass.code}`
            : undefined
        }
        details={
          selectedStudent && selectedClass && feePreview.valid
            ? [
                {
                  label: 'Học viên',
                  value: `${selectedStudent.student_code} · ${selectedStudent.full_name}`,
                },
                {
                  label: 'Lớp học',
                  value: `${selectedClass.code} · ${selectedClass.course_name}`,
                },
                {
                  label: 'Học phí áp dụng',
                  value: formatVnd(selectedClass.course_list_price),
                },
                {
                  label: 'Mức giảm',
                  value: `${feePreview.discountPercent ?? 0}%`,
                },
                {
                  label: 'Số phải thu',
                  value: formatVnd(feePreview.amountDue ?? 0),
                },
              ]
            : undefined
        }
        warningText="Học phí áp dụng sẽ được lưu cố định tại thời điểm đăng ký (BR09). Sau khi ghi nhận, lượt đăng ký không thể tự hủy trong phạm vi hệ thống hiện tại."
        confirmLabel="Xác nhận đăng ký"
        cancelLabel="Kiểm tra lại"
        variant="primary"
        loading={submitPhase.kind === 'submitting'}
        onConfirm={() => void handleConfirmSubmit()}
        onCancel={() => setConfirmSubmitOpen(false)}
      />

      {/* Hộp thoại cảnh báo rời biểu mẫu chưa lưu */}
      <ConfirmDialog
        open={confirmLeaveTarget !== null}
        title="Rời biểu mẫu chưa lưu?"
        description="Nếu rời trang, thông tin đăng ký đang chọn sẽ bị xóa."
        confirmLabel="Rời biểu mẫu"
        cancelLabel="Ở lại"
        variant="danger"
        onConfirm={() => {
          const target = confirmLeaveTarget ?? backHref;
          setConfirmLeaveTarget(null);
          router.push(target);
        }}
        onCancel={() => setConfirmLeaveTarget(null)}
      />
    </div>
  );
}
