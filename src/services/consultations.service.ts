import type { SupabaseClient } from '@supabase/supabase-js';
import type { ErrorCode, PaginatedResult } from '@/types/api';
import type { ConsultRequest, ConsultStatus, UserRole } from '@/types/database';

/**
 * Dịch vụ tiếp nhận và xử lý yêu cầu tư vấn (UC11, UC12, FR12, FR13, BR17, BR18).
 * - GL-50: luồng khách công khai (kèm trường ẩn chống bot honeypot và rate-limit).
 * - GL-51: danh sách, chi tiết, lọc, phân trang, cập nhật trạng thái/ghi chú nội bộ
 *   kèm kiểm tra vai trò và khóa lạc quan (optimistic concurrency) qua `updated_at`.
 */
export const CONSULTATIONS_SERVICE_STATUS = 'ready' as const;

export const CONSULT_STATUSES = [
  'new',
  'processing',
  'done',
  'closed',
] as const satisfies readonly ConsultStatus[];

export const MAX_STAFF_NOTE_LENGTH = 2000;

const CONSULT_REQUEST_COLUMNS =
  'id, full_name, contact, content, consent, status, staff_note, handled_by, handled_at, created_at, updated_at';

export const HONEYPOT_FIELD_NAMES = ['website', 'company_website', 'hp'] as const;

export const MIN_FULL_NAME_LENGTH = 2;
export const MAX_FULL_NAME_LENGTH = 200;
export const MAX_PHONE_LENGTH = 30;
export const MIN_PHONE_DIGITS = 8;
export const MAX_PHONE_DIGITS = 15;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_CONTACT_LENGTH = 300;
export const MAX_CONTENT_LENGTH = 2000;

export const CONSULTATION_RATE_LIMIT_MAX = 5;
export const CONSULTATION_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

const PHONE_CHAR_REGEX = /^[0-9+\-.\s()]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface CreateConsultationInput {
  fullName: string;
  contact: string;
  content: string;
  consent: true;
  honeypotTriggered: boolean;
}

export interface PublicConsultationSubmission {
  accepted: true;
  status: 'new';
  submitted_at: string;
}

export interface ConsultationActor {
  id: string;
  role: UserRole;
  fullName: string;
  isActive: boolean;
}

export interface ConsultationItem extends ConsultRequest {
  request_code: string;
  handled_by_name: string | null;
}

export interface ConsultationListSummary {
  totalAll: number;
  byStatus: Record<ConsultStatus, number>;
}

export interface ConsultationListResult extends PaginatedResult<ConsultationItem> {
  summary: ConsultationListSummary;
}

export interface ListConsultationsParams {
  page: number;
  pageSize: number;
  search?: string;
  status?: ConsultStatus;
}

export interface UpdateConsultationInput {
  status?: ConsultStatus;
  staffNote?: string | null;
  expectedUpdatedAt?: string;
}

export type ConsultationValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message?: string; field?: string };

export class ConsultationServiceError extends Error {
  readonly code: ErrorCode;
  readonly overrideMessage?: string;
  readonly field?: string;

  constructor(code: ErrorCode, overrideMessage?: string, field?: string) {
    super(overrideMessage ?? code);
    this.name = 'ConsultationServiceError';
    this.code = code;
    this.overrideMessage = overrideMessage;
    this.field = field;
  }
}

interface DbErrorLike {
  code?: string;
  message?: string;
  details?: string;
}

const rateLimitStore = new Map<string, number[]>();

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidConsultationPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_PHONE_LENGTH) {
    return false;
  }
  if (!PHONE_CHAR_REGEX.test(trimmed)) {
    return false;
  }
  const digitCount = trimmed.replace(/\D/g, '').length;
  return digitCount >= MIN_PHONE_DIGITS && digitCount <= MAX_PHONE_DIGITS;
}

export function isValidConsultationEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_EMAIL_LENGTH) {
    return false;
  }
  return EMAIL_REGEX.test(trimmed);
}

export function composeConsultationContact(
  phone: string,
  email?: string | null
): string {
  const normalizedPhone = phone.trim();
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (normalizedEmail) {
    return `${normalizedPhone} | ${normalizedEmail}`;
  }
  return normalizedPhone;
}

export function isHoneypotTriggered(raw: unknown): boolean {
  if (!isPlainObject(raw)) {
    return false;
  }
  return HONEYPOT_FIELD_NAMES.some((fieldName) => {
    const val = raw[fieldName];
    return typeof val === 'string' && val.trim().length > 0;
  });
}

export function validateCreateConsultationPayload(
  raw: unknown
): ConsultationValidationResult<CreateConsultationInput> {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Dữ liệu yêu cầu tư vấn phải là một đối tượng JSON',
    };
  }

  if (isHoneypotTriggered(raw)) {
    return {
      ok: true,
      data: {
        fullName: '',
        contact: '',
        content: '',
        consent: true,
        honeypotTriggered: true,
      },
    };
  }

  const rawFullName = raw.full_name ?? raw.fullName;
  if (typeof rawFullName !== 'string' || rawFullName.trim().length === 0) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Vui lòng nhập họ và tên.',
      field: 'full_name',
    };
  }
  const fullName = rawFullName.trim();
  if (fullName.length < MIN_FULL_NAME_LENGTH) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Họ và tên cần có ít nhất 2 ký tự.',
      field: 'full_name',
    };
  }
  if (fullName.length > MAX_FULL_NAME_LENGTH) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: `Họ và tên tối đa ${MAX_FULL_NAME_LENGTH} ký tự.`,
      field: 'full_name',
    };
  }

  const hasPhoneKey = 'phone' in raw;
  const hasContactKey = 'contact' in raw;
  const hasEmailKey = 'email' in raw;
  const useFormMode = hasPhoneKey || (!hasContactKey && hasEmailKey);

  let contact = '';

  if (useFormMode) {
    const rawPhone = raw.phone;
    if (typeof rawPhone !== 'string' || rawPhone.trim().length === 0) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập số điện thoại.',
        field: 'phone',
      };
    }
    const phone = rawPhone.trim();
    if (!isValidConsultationPhone(phone)) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ số điện thoại.',
        field: 'phone',
      };
    }

    let normalizedEmail: string | null = null;
    if (raw.email !== undefined && raw.email !== null) {
      if (typeof raw.email !== 'string') {
        return {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: 'Kiểm tra địa chỉ email hoặc để trống.',
          field: 'email',
        };
      }
      const trimmedEmail = raw.email.trim();
      if (trimmedEmail.length > 0) {
        if (!isValidConsultationEmail(trimmedEmail)) {
          return {
            ok: false,
            code: 'VALIDATION_ERROR',
            message: 'Kiểm tra địa chỉ email hoặc để trống.',
            field: 'email',
          };
        }
        normalizedEmail = trimmedEmail.toLowerCase();
      }
    }

    contact = composeConsultationContact(phone, normalizedEmail);
    if (contact.length > MAX_CONTACT_LENGTH) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Thông tin liên hệ vượt quá độ dài cho phép.',
        field: 'email',
      };
    }
  } else {
    const rawContact = raw.contact;
    if (typeof rawContact !== 'string' || rawContact.trim().length === 0) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập số điện thoại hoặc email liên hệ.',
        field: 'contact',
      };
    }
    contact = rawContact.trim();
    if (
      contact.length > MAX_CONTACT_LENGTH ||
      (!isValidConsultationPhone(contact) && !isValidConsultationEmail(contact))
    ) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập số điện thoại hoặc email liên hệ hợp lệ.',
        field: 'contact',
      };
    }
    if (isValidConsultationEmail(contact)) {
      contact = contact.toLowerCase();
    }
  }

  const rawContent = raw.content;
  if (typeof rawContent !== 'string' || rawContent.trim().length === 0) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Vui lòng nhập nội dung cần tư vấn.',
      field: 'content',
    };
  }
  const content = rawContent.trim();
  if (content.length > MAX_CONTENT_LENGTH) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: `Nội dung cần tư vấn tối đa ${MAX_CONTENT_LENGTH} ký tự.`,
      field: 'content',
    };
  }

  if (raw.consent !== true) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Bạn cần đồng ý để trung tâm liên hệ lại trước khi gửi.',
      field: 'consent',
    };
  }

  return {
    ok: true,
    data: {
      fullName,
      contact,
      content,
      consent: true,
      honeypotTriggered: false,
    },
  };
}

export function mapConsultationDbError(
  error: DbErrorLike | null | undefined,
  context: 'create' | 'read' | 'update' = 'create'
): ConsultationServiceError {
  if (!error) {
    return new ConsultationServiceError('INTERNAL_ERROR');
  }
  if (error.code === '42501') {
    const message =
      context === 'update'
        ? 'Chỉ nhân viên tư vấn mới được cập nhật yêu cầu tư vấn.'
        : context === 'read'
          ? 'Bạn không có quyền xem yêu cầu tư vấn.'
          : 'Không có quyền gửi yêu cầu tư vấn.';
    return new ConsultationServiceError('FORBIDDEN', message);
  }
  if (error.code === 'PGRST116') {
    return new ConsultationServiceError(
      'NOT_FOUND',
      'Không tìm thấy yêu cầu tư vấn.'
    );
  }
  if (
    error.code === '23514' ||
    error.code === '22001' ||
    error.code === '22P02'
  ) {
    const message =
      context === 'update'
        ? 'Dữ liệu cập nhật yêu cầu tư vấn chưa hợp lệ.'
        : context === 'read'
          ? 'Tham số tra cứu yêu cầu tư vấn chưa hợp lệ.'
          : 'Thông tin gửi yêu cầu tư vấn chưa hợp lệ.';
    return new ConsultationServiceError('VALIDATION_ERROR', message);
  }
  return new ConsultationServiceError('INTERNAL_ERROR');
}

export function isConsultStatus(value: unknown): value is ConsultStatus {
  return (
    typeof value === 'string' &&
    (CONSULT_STATUSES as readonly string[]).includes(value)
  );
}

export function formatConsultationCode(id: string): string {
  const compact = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return compact ? `YC-${compact}` : id;
}

export function parseConsultStatusFilter(
  raw: string | null | undefined
): { ok: true; value?: ConsultStatus } | { ok: false } {
  if (raw === null || raw === undefined) {
    return { ok: true, value: undefined };
  }
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized === 'all') {
    return { ok: true, value: undefined };
  }
  if (isConsultStatus(normalized)) {
    return { ok: true, value: normalized };
  }
  return { ok: false };
}

export function validateUpdateConsultationPayload(
  raw: unknown
): ConsultationValidationResult<UpdateConsultationInput> {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Dữ liệu cập nhật phải là một đối tượng JSON.',
    };
  }

  const data: UpdateConsultationInput = {};

  if ('status' in raw && raw.status !== undefined) {
    if (!isConsultStatus(raw.status)) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Trạng thái yêu cầu tư vấn không hợp lệ.',
        field: 'status',
      };
    }
    data.status = raw.status;
  }

  const hasStaffNote = 'staff_note' in raw && raw.staff_note !== undefined;
  const hasCamelStaffNote = 'staffNote' in raw && raw.staffNote !== undefined;
  if (hasStaffNote || hasCamelStaffNote) {
    const rawNote = hasStaffNote ? raw.staff_note : raw.staffNote;
    if (rawNote === null) {
      data.staffNote = null;
    } else if (typeof rawNote === 'string') {
      const trimmed = rawNote.trim();
      if (trimmed.length > MAX_STAFF_NOTE_LENGTH) {
        return {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: `Ghi chú nội bộ tối đa ${MAX_STAFF_NOTE_LENGTH} ký tự.`,
          field: 'staff_note',
        };
      }
      data.staffNote = trimmed.length === 0 ? null : trimmed;
    } else {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Ghi chú nội bộ phải là chuỗi văn bản.',
        field: 'staff_note',
      };
    }
  }

  const hasExpectedSnake =
    'expected_updated_at' in raw && raw.expected_updated_at !== undefined;
  const hasExpectedCamel =
    'expectedUpdatedAt' in raw && raw.expectedUpdatedAt !== undefined;
  if (hasExpectedSnake || hasExpectedCamel) {
    const rawExpected = hasExpectedSnake
      ? raw.expected_updated_at
      : raw.expectedUpdatedAt;
    if (rawExpected !== null) {
      if (
        typeof rawExpected !== 'string' ||
        rawExpected.trim().length === 0 ||
        Number.isNaN(Date.parse(rawExpected.trim()))
      ) {
        return {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: 'Mốc thời gian cập nhật dự kiến không hợp lệ.',
          field: 'expected_updated_at',
        };
      }
      data.expectedUpdatedAt = rawExpected.trim();
    }
  }

  if (!('status' in data) && !('staffNote' in data)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Cần cung cấp trạng thái hoặc ghi chú xử lý để cập nhật.',
    };
  }

  return { ok: true, data };
}

function assertConsultationReadActor(actor: ConsultationActor): void {
  if (
    actor.isActive !== true ||
    (actor.role !== 'advisor' && actor.role !== 'admin')
  ) {
    throw new ConsultationServiceError(
      'FORBIDDEN',
      'Bạn không có quyền xem yêu cầu tư vấn.'
    );
  }
}

function assertConsultationWriteActor(actor: ConsultationActor): void {
  if (actor.isActive !== true || actor.role !== 'advisor') {
    throw new ConsultationServiceError(
      'FORBIDDEN',
      'Chỉ nhân viên tư vấn mới được cập nhật yêu cầu tư vấn.'
    );
  }
}

function normalizeTimestampForComparison(value: string): string | null {
  const trimmed = value.trim().replace(/\+00:00$/, 'Z').replace(/-00:00$/, 'Z');
  const match =
    /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d+))?Z$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const base = match[1];
  const fraction = (match[2] ?? '').padEnd(6, '0').slice(0, 6);
  return `${base}.${fraction}Z`;
}

function isSameTimestamp(a: string, b: string): boolean {
  const parsedA = Date.parse(a);
  const parsedB = Date.parse(b);
  if (Number.isNaN(parsedA) || Number.isNaN(parsedB)) {
    return a.trim() === b.trim();
  }
  if (parsedA !== parsedB) {
    return false;
  }
  const normA = normalizeTimestampForComparison(a);
  const normB = normalizeTimestampForComparison(b);
  if (normA && normB) {
    const hasSubMsA = normA.slice(-4, -1) !== '000';
    const hasSubMsB = normB.slice(-4, -1) !== '000';
    if (hasSubMsA && hasSubMsB) {
      return normA === normB;
    }
  }
  return true;
}

function normalizeConsultRequestRow(row: Record<string, unknown>): ConsultRequest {
  const rawStatus = row.status;
  const status: ConsultStatus = isConsultStatus(rawStatus) ? rawStatus : 'new';

  return {
    id: String(row.id ?? ''),
    full_name: String(row.full_name ?? ''),
    contact: String(row.contact ?? ''),
    content: String(row.content ?? ''),
    consent: row.consent === true,
    status,
    staff_note: typeof row.staff_note === 'string' ? row.staff_note : null,
    handled_by: typeof row.handled_by === 'string' ? row.handled_by : null,
    handled_at: typeof row.handled_at === 'string' ? row.handled_at : null,
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  };
}

function toConsultationItem(
  row: ConsultRequest,
  handlerNames: Map<string, string>
): ConsultationItem {
  return {
    ...row,
    request_code: formatConsultationCode(row.id),
    handled_by_name: row.handled_by
      ? (handlerNames.get(row.handled_by) ?? null)
      : null,
  };
}

async function resolveHandlerNames(
  supabase: SupabaseClient,
  actor: ConsultationActor,
  handlerIds: readonly (string | null)[]
): Promise<Map<string, string>> {
  const nameById = new Map<string, string>();
  if (actor.id && actor.fullName) {
    nameById.set(actor.id, actor.fullName);
  }

  const missingIds = Array.from(
    new Set(
      handlerIds.filter(
        (id): id is string =>
          typeof id === 'string' && id.length > 0 && !nameById.has(id)
      )
    )
  );

  if (missingIds.length === 0) {
    return nameById;
  }

  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', missingIds);

    if (!error && Array.isArray(data)) {
      for (const profile of data as Array<Record<string, unknown>>) {
        if (
          typeof profile.id === 'string' &&
          typeof profile.full_name === 'string' &&
          profile.full_name.trim().length > 0
        ) {
          nameById.set(profile.id, profile.full_name);
        }
      }
    }
  } catch {
    // Bỏ qua nếu RLS giới hạn đọc hồ sơ nhân viên khác (vd. advisor chỉ thấy hồ sơ chính mình).
  }

  return nameById;
}

export async function listConsultations(
  supabase: SupabaseClient,
  actor: ConsultationActor,
  params: ListConsultationsParams
): Promise<ConsultationListResult> {
  assertConsultationReadActor(actor);

  const { data, error } = await supabase
    .from('consult_requests')
    .select(CONSULT_REQUEST_COLUMNS)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (error) {
    throw mapConsultationDbError(error, 'read');
  }

  const allRows = ((data ?? []) as Array<Record<string, unknown>>).map(
    normalizeConsultRequestRow
  );

  const byStatus: Record<ConsultStatus, number> = {
    new: 0,
    processing: 0,
    done: 0,
    closed: 0,
  };
  for (const row of allRows) {
    byStatus[row.status] += 1;
  }

  const handlerNames = await resolveHandlerNames(
    supabase,
    actor,
    allRows.map((row) => row.handled_by)
  );

  const enrichedAll = allRows.map((row) => toConsultationItem(row, handlerNames));

  const normalizedSearch = params.search?.trim().toLowerCase() ?? '';
  const compactSearch = normalizedSearch.replace(/-/g, '');

  const filtered = enrichedAll.filter((item) => {
    if (params.status && item.status !== params.status) {
      return false;
    }
    if (normalizedSearch.length > 0) {
      const codeLower = item.request_code.toLowerCase();
      const compactCodeLower = codeLower.replace(/-/g, '');
      const matches =
        codeLower.includes(normalizedSearch) ||
        (compactSearch.length > 0 && compactCodeLower.includes(compactSearch)) ||
        item.id.toLowerCase().includes(normalizedSearch) ||
        item.full_name.toLowerCase().includes(normalizedSearch) ||
        item.contact.toLowerCase().includes(normalizedSearch) ||
        item.content.toLowerCase().includes(normalizedSearch) ||
        (item.staff_note ?? '').toLowerCase().includes(normalizedSearch) ||
        (item.handled_by_name ?? '').toLowerCase().includes(normalizedSearch);
      if (!matches) {
        return false;
      }
    }
    return true;
  });

  const safePageSize = Math.max(1, Math.min(100, Math.floor(params.pageSize)));
  const safePage = Math.max(1, Math.floor(params.page));
  const total = filtered.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / safePageSize);
  const start = (safePage - 1) * safePageSize;
  const items = filtered.slice(start, start + safePageSize);

  return {
    items,
    pagination: {
      page: safePage,
      pageSize: safePageSize,
      total,
      totalPages,
    },
    summary: {
      totalAll: allRows.length,
      byStatus,
    },
  };
}

export async function getConsultationById(
  supabase: SupabaseClient,
  actor: ConsultationActor,
  consultationId: string
): Promise<ConsultationItem> {
  assertConsultationReadActor(actor);

  const { data, error } = await supabase
    .from('consult_requests')
    .select(CONSULT_REQUEST_COLUMNS)
    .eq('id', consultationId)
    .maybeSingle();

  if (error) {
    throw mapConsultationDbError(error, 'read');
  }

  if (!data) {
    throw new ConsultationServiceError(
      'NOT_FOUND',
      'Không tìm thấy yêu cầu tư vấn.'
    );
  }

  const row = normalizeConsultRequestRow(data as Record<string, unknown>);
  const handlerNames = await resolveHandlerNames(supabase, actor, [
    row.handled_by,
  ]);
  return toConsultationItem(row, handlerNames);
}

export async function updateConsultation(
  supabase: SupabaseClient,
  actor: ConsultationActor,
  consultationId: string,
  input: UpdateConsultationInput
): Promise<ConsultationItem> {
  assertConsultationWriteActor(actor);

  const { data: existingData, error: existingError } = await supabase
    .from('consult_requests')
    .select(CONSULT_REQUEST_COLUMNS)
    .eq('id', consultationId)
    .maybeSingle();

  if (existingError) {
    throw mapConsultationDbError(existingError, 'update');
  }

  if (!existingData) {
    throw new ConsultationServiceError(
      'NOT_FOUND',
      'Không tìm thấy yêu cầu tư vấn.'
    );
  }

  const existing = normalizeConsultRequestRow(
    existingData as Record<string, unknown>
  );

  if (
    input.expectedUpdatedAt &&
    !isSameTimestamp(existing.updated_at, input.expectedUpdatedAt)
  ) {
    throw new ConsultationServiceError(
      'CONFLICT',
      'Yêu cầu vừa được người khác cập nhật'
    );
  }

  const updatePayload: Record<string, unknown> = {
    handled_by: actor.id,
    handled_at: new Date().toISOString(),
  };

  if (input.status !== undefined) {
    updatePayload.status = input.status;
  }
  if ('staffNote' in input) {
    updatePayload.staff_note = input.staffNote ?? null;
  }

  let updateQuery = supabase
    .from('consult_requests')
    .update(updatePayload)
    .eq('id', consultationId);

  if (input.expectedUpdatedAt) {
    updateQuery = updateQuery.eq('updated_at', existing.updated_at);
  }

  const { data: updatedData, error: updateError } = await updateQuery
    .select(CONSULT_REQUEST_COLUMNS)
    .maybeSingle();

  if (updateError) {
    throw mapConsultationDbError(updateError, 'update');
  }

  if (!updatedData) {
    if (input.expectedUpdatedAt) {
      throw new ConsultationServiceError(
        'CONFLICT',
        'Yêu cầu vừa được người khác cập nhật'
      );
    }
    throw new ConsultationServiceError(
      'NOT_FOUND',
      'Không tìm thấy yêu cầu tư vấn.'
    );
  }

  const updated = normalizeConsultRequestRow(
    updatedData as Record<string, unknown>
  );
  const handlerNames = new Map<string, string>();
  if (actor.id && actor.fullName) {
    handlerNames.set(actor.id, actor.fullName);
  }
  return toConsultationItem(updated, handlerNames);
}

export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }

  return 'unknown';
}

export function checkConsultationRateLimit(
  key: string,
  now: number = Date.now(),
  options?: { max?: number; windowMs?: number }
): { allowed: boolean; retryAfterSeconds: number } {
  const max = options?.max ?? CONSULTATION_RATE_LIMIT_MAX;
  const windowMs = options?.windowMs ?? CONSULTATION_RATE_LIMIT_WINDOW_MS;
  const normalizedKey = key.trim() || 'unknown';
  const windowStart = now - windowMs;

  if (rateLimitStore.size > 500) {
    for (const [entryKey, timestamps] of rateLimitStore.entries()) {
      const active = timestamps.filter((ts) => ts > windowStart);
      if (active.length === 0) {
        rateLimitStore.delete(entryKey);
      } else {
        rateLimitStore.set(entryKey, active);
      }
    }
  }

  const existing = rateLimitStore.get(normalizedKey) ?? [];
  const activeTimestamps = existing.filter((ts) => ts > windowStart);

  if (activeTimestamps.length >= max) {
    rateLimitStore.set(normalizedKey, activeTimestamps);
    const oldest = activeTimestamps[0] ?? now;
    const retryAfterMs = Math.max(oldest + windowMs - now, 1000);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  activeTimestamps.push(now);
  rateLimitStore.set(normalizedKey, activeTimestamps);

  return {
    allowed: true,
    retryAfterSeconds: 0,
  };
}

export function resetConsultationRateLimitStore(): void {
  rateLimitStore.clear();
}

export async function createPublicConsultation(
  supabase: SupabaseClient,
  input: CreateConsultationInput
): Promise<PublicConsultationSubmission> {
  const submittedAt = new Date().toISOString();

  if (input.honeypotTriggered) {
    return {
      accepted: true,
      status: 'new',
      submitted_at: submittedAt,
    };
  }

  const { error } = await supabase.from('consult_requests').insert({
    full_name: input.fullName,
    contact: input.contact,
    content: input.content,
    consent: true,
    status: 'new',
  });

  if (error) {
    throw mapConsultationDbError(error);
  }

  return {
    accepted: true,
    status: 'new',
    submitted_at: submittedAt,
  };
}
