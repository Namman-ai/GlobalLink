'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Mail,
  Pencil,
  Phone,
  RefreshCw,
} from 'lucide-react';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  FormField,
  LoadingState,
  SelectInput,
  TextareaInput,
} from '@/components/ui';
import type { ConsultationItem } from '@/services/consultations.service';
import type { ConsultStatus } from '@/types/database';
import {
  CLIENT_MAX_STAFF_NOTE_LENGTH,
  CONSULT_STATUS_BADGE_VARIANTS,
  CONSULT_STATUS_LABELS,
  CONSULT_STATUS_OPTIONS,
  formatConsultationContactParts,
  formatDateTimeVi,
  readApiResponse,
  validateStaffNoteClient,
  type ConsultationNotice,
} from './format';

export interface ConsultationDetailViewProps {
  consultation: ConsultationItem | null;
  loading: boolean;
  error: string | null;
  canEdit: boolean;
  successNotice: ConsultationNotice | null;
  onBack: () => void;
  onRetry: () => void;
  onReloadDetail: () => Promise<void> | void;
  onUpdated: (updated: ConsultationItem) => void;
  onDismissSuccess: () => void;
}

export function ConsultationDetailView({
  consultation,
  loading,
  error,
  canEdit,
  successNotice,
  onBack,
  onRetry,
  onReloadDetail,
  onUpdated,
  onDismissSuccess,
}: ConsultationDetailViewProps) {
  const [editing, setEditing] = useState(false);
  const [draftStatus, setDraftStatus] = useState<ConsultStatus>('new');
  const [draftNote, setDraftNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{
    kind: 'error' | 'conflict';
    title: string;
    message: string;
  } | null>(null);
  const [hasFailedSave, setHasFailedSave] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);
  const [reloadingConflict, setReloadingConflict] = useState(false);

  const [pendingLeaveAction, setPendingLeaveAction] = useState<
    (() => void) | null
  >(null);

  const originalNote = consultation?.staff_note ?? '';
  const isDirty = Boolean(
    editing &&
      consultation &&
      (draftStatus !== consultation.status || draftNote !== originalNote)
  );

  useEffect(() => {
    if (!isDirty) {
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
  }, [isDirty]);

  function startEditing() {
    if (!consultation || !canEdit) {
      return;
    }
    onDismissSuccess();
    setDraftStatus(consultation.status);
    setDraftNote(consultation.staff_note ?? '');
    setNoteError(null);
    setSaveError(null);
    setHasFailedSave(false);
    setCopiedNote(false);
    setEditing(true);
  }

  function exitEditing() {
    setEditing(false);
    setNoteError(null);
    setSaveError(null);
    setHasFailedSave(false);
    setCopiedNote(false);
  }

  function requestLeave(action: () => void) {
    if (saving) {
      return;
    }
    if (isDirty) {
      setPendingLeaveAction(() => action);
      return;
    }
    action();
  }

  async function handleCopyNote() {
    if (!draftNote) {
      return;
    }
    try {
      await navigator.clipboard.writeText(draftNote);
      setCopiedNote(true);
      setTimeout(() => setCopiedNote(false), 2000);
    } catch {
      setCopiedNote(false);
    }
  }

  async function handleReloadAfterConflict() {
    setReloadingConflict(true);
    try {
      await onReloadDetail();
      exitEditing();
    } finally {
      setReloadingConflict(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!consultation || !canEdit || saving) {
      return;
    }

    const validationError = validateStaffNoteClient(draftNote);
    if (validationError) {
      setNoteError(validationError);
      return;
    }

    setNoteError(null);
    setSaveError(null);
    setSaving(true);

    try {
      const response = await fetch(`/api/consultations/${consultation.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: draftStatus,
          staff_note: draftNote.trim().length > 0 ? draftNote.trim() : null,
          expected_updated_at: consultation.updated_at,
        }),
      });

      const result = await readApiResponse<ConsultationItem>(response);

      if (!result.ok) {
        if (result.status === 409 || result.error.code === 'CONFLICT') {
          setHasFailedSave(true);
          setSaveError({
            kind: 'conflict',
            title: 'Yêu cầu vừa được người khác cập nhật',
            message:
              'Bản nháp của bạn chưa được lưu. Sao chép ghi chú trước khi tải lại dữ liệu.',
          });
          return;
        }

        if (result.error.field === 'staff_note') {
          setNoteError(result.error.message);
        }

        setHasFailedSave(true);
        setSaveError({
          kind: 'error',
          title: 'Chưa lưu được thay đổi',
          message:
            result.status >= 500
              ? 'Ghi chú và trạng thái bạn vừa chọn vẫn còn trên màn hình. Hãy thử lưu lại.'
              : result.error.message ||
                'Ghi chú và trạng thái bạn vừa chọn vẫn còn trên màn hình. Hãy thử lưu lại.',
        });
        return;
      }

      exitEditing();
      onUpdated(result.data);
    } catch {
      setHasFailedSave(true);
      setSaveError({
        kind: 'error',
        title: 'Chưa lưu được thay đổi',
        message:
          'Ghi chú và trạng thái bạn vừa chọn vẫn còn trên màn hình. Hãy thử lưu lại.',
      });
    } finally {
      setSaving(false);
    }
  }

  const backButton = (
    <button
      type="button"
      onClick={() => requestLeave(onBack)}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-blue-600"
    >
      <ArrowLeft className="h-4 w-4" />
      <span>Về danh sách yêu cầu</span>
    </button>
  );

  if (loading) {
    return (
      <div className="space-y-6">
        {backButton}
        <LoadingState label="Đang tải chi tiết yêu cầu tư vấn..." />
      </div>
    );
  }

  if (error || !consultation) {
    return (
      <div className="space-y-6">
        {backButton}
        <AlertBanner
          variant="error"
          title="Không tải được yêu cầu tư vấn"
          message={error ?? 'Không tìm thấy yêu cầu tư vấn.'}
          onRetry={onRetry}
        />
      </div>
    );
  }

  const contactParts = formatConsultationContactParts(consultation.contact);
  const handlerLabel =
    consultation.handled_by_name ??
    (consultation.handled_by ? 'Nhân viên tư vấn' : 'Chưa có');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {backButton}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Yêu cầu {consultation.request_code}
          </h1>
          <Badge variant={CONSULT_STATUS_BADGE_VARIANTS[consultation.status]}>
            {CONSULT_STATUS_LABELS[consultation.status]}
          </Badge>
          {!canEdit && <Badge variant="neutral">Chỉ xem</Badge>}
        </div>
      </div>

      {successNotice && (
        <AlertBanner
          variant={successNotice.variant ?? 'success'}
          title={successNotice.title}
          message={successNotice.message}
          onDismiss={onDismissSuccess}
        />
      )}

      {saveError && saveError.kind === 'conflict' && (
        <AlertBanner
          variant="warning"
          title={saveError.title}
          message={saveError.message}
        >
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {draftNote.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleCopyNote()}
              >
                {copiedNote ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Sao chép ghi chú</span>
                  </>
                )}
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={reloadingConflict}
              loadingText="Đang tải lại..."
              onClick={() => void handleReloadAfterConflict()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Tải lại dữ liệu</span>
            </Button>
          </div>
        </AlertBanner>
      )}

      {saveError && saveError.kind === 'error' && (
        <AlertBanner
          variant="error"
          title={saveError.title}
          message={saveError.message}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Thông tin khách hàng */}
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Thông tin khách hàng
            </h2>
          </div>

          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Khách
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {consultation.full_name}
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Liên hệ
              </dt>
              <dd className="mt-1 space-y-1 text-sm text-slate-900">
                {contactParts.phone && (
                  <div className="flex items-center gap-1.5 font-medium">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{contactParts.phone}</span>
                  </div>
                )}
                {contactParts.email && (
                  <div className="flex items-center gap-1.5 text-slate-700">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="break-all">{contactParts.email}</span>
                  </div>
                )}
                {!contactParts.phone && !contactParts.email && (
                  <span>{contactParts.raw || '—'}</span>
                )}
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Đồng ý liên hệ lại
              </dt>
              <dd className="mt-1">
                <Badge variant={consultation.consent ? 'success' : 'danger'}>
                  {consultation.consent ? 'Có' : 'Không'}
                </Badge>
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Thời điểm gửi
              </dt>
              <dd className="mt-1 text-sm text-slate-700">
                {formatDateTimeVi(consultation.created_at)}
              </dd>
            </div>
          </dl>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Nội dung
            </h3>
            <p className="mt-2 whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-800">
              {consultation.content}
            </p>
          </div>

          {canEdit && (
            <div className="border-t border-slate-100 pt-4">
              <Link
                href="/classes"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline"
              >
                <span>Tra cứu lớp còn chỗ</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </section>

        {/* Xử lý nội bộ */}
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
          <div className="space-y-1 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Xử lý yêu cầu
            </h2>
            <p className="text-xs text-slate-500">
              Người xử lý ·{' '}
              <span className="font-medium text-slate-700">{handlerLabel}</span>
              {consultation.handled_at && (
                <span>
                  {' '}
                  · Cập nhật lúc {formatDateTimeVi(consultation.handled_at)}
                </span>
              )}
            </p>
          </div>

          {!editing ? (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Trạng thái
                </p>
                <div className="mt-1.5">
                  <Badge
                    variant={CONSULT_STATUS_BADGE_VARIANTS[consultation.status]}
                  >
                    {CONSULT_STATUS_LABELS[consultation.status]}
                  </Badge>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Ghi chú nội bộ
                </p>
                {consultation.staff_note ? (
                  <p className="mt-1.5 whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-sm leading-relaxed text-slate-800">
                    {consultation.staff_note}
                  </p>
                ) : (
                  <p className="mt-1.5 rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-3.5 text-sm italic text-slate-500">
                    Chưa có ghi chú
                  </p>
                )}
              </div>

              {canEdit ? (
                <div className="pt-1">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={startEditing}
                    className="w-full sm:w-auto"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>Cập nhật yêu cầu</span>
                  </Button>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                  Tài khoản Quản trị viên chỉ có quyền xem yêu cầu tư vấn
                  (BR17).
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <FormField htmlFor="consult-status" label="Trạng thái" required>
                <SelectInput
                  id="consult-status"
                  value={draftStatus}
                  disabled={saving}
                  onChange={(event) => {
                    setDraftStatus(event.target.value as ConsultStatus);
                  }}
                >
                  {CONSULT_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </SelectInput>
              </FormField>

              <FormField
                htmlFor="consult-staff-note"
                label="Ghi chú nội bộ"
                hint={`${draftNote.trim().length} / ${CLIENT_MAX_STAFF_NOTE_LENGTH} ký tự`}
                error={noteError ?? undefined}
              >
                <TextareaInput
                  id="consult-staff-note"
                  rows={5}
                  value={draftNote}
                  disabled={saving}
                  hasError={Boolean(noteError)}
                  placeholder="Ghi lại nội dung đã trao đổi hoặc lịch hẹn với khách..."
                  onChange={(event) => {
                    setDraftNote(event.target.value);
                    if (noteError) {
                      setNoteError(null);
                    }
                  }}
                />
              </FormField>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={saving}
                  onClick={() => requestLeave(exitEditing)}
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={saving}
                  loadingText="Đang lưu..."
                  disabled={saveError?.kind === 'conflict'}
                >
                  {hasFailedSave ? 'Thử lưu lại' : 'Lưu thay đổi'}
                </Button>
              </div>
            </form>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={pendingLeaveAction !== null}
        title="Bỏ thay đổi chưa lưu?"
        description="Nếu rời trang, bạn sẽ mất những thay đổi vừa nhập."
        confirmLabel="Bỏ thay đổi"
        cancelLabel="Tiếp tục sửa"
        variant="danger"
        onCancel={() => setPendingLeaveAction(null)}
        onConfirm={() => {
          const action = pendingLeaveAction;
          setPendingLeaveAction(null);
          exitEditing();
          action?.();
        }}
      />
    </div>
  );
}
