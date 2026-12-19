import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { POST as postConsultationRoute } from '@/app/api/consultations/route';
import {
  CONSULTATIONS_SERVICE_STATUS,
  CONSULTATION_RATE_LIMIT_MAX,
  CONSULT_STATUSES,
  ConsultationServiceError,
  MAX_STAFF_NOTE_LENGTH,
  checkConsultationRateLimit,
  composeConsultationContact,
  createPublicConsultation,
  extractClientIp,
  formatConsultationCode,
  getConsultationById,
  isConsultStatus,
  isHoneypotTriggered,
  isValidConsultationEmail,
  isValidConsultationPhone,
  listConsultations,
  mapConsultationDbError,
  parseConsultStatusFilter,
  resetConsultationRateLimitStore,
  updateConsultation,
  validateCreateConsultationPayload,
  validateUpdateConsultationPayload,
  type ConsultationActor,
} from '@/services/consultations.service';
import {
  buildPaginationFallbackNotice,
  buildSavedNotice,
  formatConsultationContactParts,
  formatDateTimeVi,
  getEmptyFilterTitle,
  validateStaffNoteClient,
} from '@/components/consultations/format';
import type { ConsultRequest } from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

interface MockInsertCapture {
  table: string;
  op: 'insert' | 'select';
  payload?: unknown;
  calledSelectAfterInsert: boolean;
}

function createConsultationsMockClient(
  handler: (capture: MockInsertCapture) => {
    error?: { code?: string; message?: string; details?: string } | null;
  }
): { client: SupabaseClient; captures: MockInsertCapture[] } {
  const captures: MockInsertCapture[] = [];

  const client = {
    from(table: string) {
      const capture: MockInsertCapture = {
        table,
        op: 'select',
        calledSelectAfterInsert: false,
      };
      captures.push(capture);

      const builder = {
        insert(payload: unknown) {
          capture.op = 'insert';
          capture.payload = payload;
          return builder;
        },
        select() {
          if (capture.op === 'insert') {
            capture.calledSelectAfterInsert = true;
          }
          return builder;
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?:
            | ((value: {
                error?: { code?: string; message?: string; details?: string } | null;
              }) => TResult1 | PromiseLike<TResult1>)
            | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return Promise.resolve(handler(capture)).then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
  };

  return { client: client as unknown as SupabaseClient, captures };
}

test('validators: phone, email, composeConsultationContact & honeypot', () => {
  assert.equal(isValidConsultationPhone('0909 123 456'), true);
  assert.equal(isValidConsultationPhone('+84 912-345-678'), true);
  assert.equal(isValidConsultationPhone('09'), false);
  assert.equal(isValidConsultationPhone('0909abc123'), false);

  assert.equal(isValidConsultationEmail('minh@globallink.edu.vn'), true);
  assert.equal(isValidConsultationEmail('minh@'), false);
  assert.equal(isValidConsultationEmail('not-an-email'), false);

  assert.equal(composeConsultationContact(' 0909123456 ', ''), '0909123456');
  assert.equal(
    composeConsultationContact(' 0909123456 ', ' Minh@Example.COM '),
    '0909123456 | minh@example.com'
  );

  assert.equal(isHoneypotTriggered({ website: '' }), false);
  assert.equal(isHoneypotTriggered({ website: '   ' }), false);
  assert.equal(isHoneypotTriggered({ website: 'https://spam.example' }), true);
  assert.equal(isHoneypotTriggered({ company_website: 'bot' }), true);
  assert.equal(isHoneypotTriggered({ hp: '1' }), true);
});

test('validateCreateConsultationPayload: hỗ trợ cả payload biểu mẫu UI và payload contact trực tiếp (TC24, BR18)', () => {
  const formValid = validateCreateConsultationPayload({
    full_name: '  Nguyễn Minh Anh  ',
    phone: ' 0909123456 ',
    email: ' Minh@Example.com ',
    content: '  Mình muốn tư vấn khóa IELTS buổi tối.  ',
    consent: true,
    status: 'done',
    staff_note: 'injected',
    handled_by: '00000000-0000-4000-8000-000000000001',
  });
  assert.equal(formValid.ok, true);
  if (formValid.ok) {
    assert.deepEqual(formValid.data, {
      fullName: 'Nguyễn Minh Anh',
      contact: '0909123456 | minh@example.com',
      content: 'Mình muốn tư vấn khóa IELTS buổi tối.',
      consent: true,
      honeypotTriggered: false,
    });
  }

  const formNoEmail = validateCreateConsultationPayload({
    full_name: 'Trần Văn Bình',
    phone: '0912345678',
    email: '',
    content: 'Hỏi lịch khai giảng lớp giao tiếp.',
    consent: true,
  });
  assert.equal(formNoEmail.ok, true);
  if (formNoEmail.ok) {
    assert.equal(formNoEmail.data.contact, '0912345678');
  }

  const directContactEmail = validateCreateConsultationPayload({
    fullName: 'Lê Thị Hoa',
    contact: 'HOA@EXAMPLE.COM',
    content: 'Nhờ trung tâm tư vấn lộ trình TOEIC.',
    consent: true,
  });
  assert.equal(directContactEmail.ok, true);
  if (directContactEmail.ok) {
    assert.equal(directContactEmail.data.contact, 'hoa@example.com');
  }

  const honeypotPayload = validateCreateConsultationPayload({
    full_name: '',
    website: 'https://bot-link.example',
    consent: false,
  });
  assert.equal(honeypotPayload.ok, true);
  if (honeypotPayload.ok) {
    assert.equal(honeypotPayload.data.honeypotTriggered, true);
  }

  const nonObject = validateCreateConsultationPayload('invalid');
  assert.equal(nonObject.ok, false);

  const shortName = validateCreateConsultationPayload({
    full_name: 'A',
    phone: '0909123456',
    content: 'Cần tư vấn',
    consent: true,
  });
  assert.deepEqual(shortName, {
    ok: false,
    code: 'VALIDATION_ERROR',
    message: 'Họ và tên cần có ít nhất 2 ký tự.',
    field: 'full_name',
  });

  const invalidPhone = validateCreateConsultationPayload({
    full_name: 'Nguyễn Minh',
    phone: '09',
    email: '',
    content: 'Cần tư vấn',
    consent: true,
  });
  assert.deepEqual(invalidPhone, {
    ok: false,
    code: 'VALIDATION_ERROR',
    message: 'Vui lòng nhập đầy đủ số điện thoại.',
    field: 'phone',
  });

  const invalidEmail = validateCreateConsultationPayload({
    full_name: 'Nguyễn Minh',
    phone: '0909123456',
    email: 'minh@',
    content: 'Cần tư vấn',
    consent: true,
  });
  assert.deepEqual(invalidEmail, {
    ok: false,
    code: 'VALIDATION_ERROR',
    message: 'Kiểm tra địa chỉ email hoặc để trống.',
    field: 'email',
  });

  const invalidDirectContact = validateCreateConsultationPayload({
    full_name: 'Nguyễn Minh',
    contact: 'abc',
    content: 'Cần tư vấn',
    consent: true,
  });
  assert.equal(invalidDirectContact.ok, false);
  if (!invalidDirectContact.ok) {
    assert.equal(invalidDirectContact.field, 'contact');
  }

  const emptyContent = validateCreateConsultationPayload({
    full_name: 'Nguyễn Minh',
    phone: '0909123456',
    content: '   ',
    consent: true,
  });
  assert.deepEqual(emptyContent, {
    ok: false,
    code: 'VALIDATION_ERROR',
    message: 'Vui lòng nhập nội dung cần tư vấn.',
    field: 'content',
  });

  const tooLongContent = validateCreateConsultationPayload({
    full_name: 'Nguyễn Minh',
    phone: '0909123456',
    content: 'x'.repeat(2001),
    consent: true,
  });
  assert.equal(tooLongContent.ok, false);
  if (!tooLongContent.ok) {
    assert.equal(tooLongContent.field, 'content');
  }

  for (const badConsent of [false, 'true', 1, undefined, null]) {
    const res = validateCreateConsultationPayload({
      full_name: 'Nguyễn Minh',
      phone: '0909123456',
      content: 'Cần tư vấn khóa học',
      consent: badConsent,
    });
    assert.deepEqual(res, {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Bạn cần đồng ý để trung tâm liên hệ lại trước khi gửi.',
      field: 'consent',
    });
  }
});

test('createPublicConsultation: chèn consult_requests đúng schema, không gọi .select() và bỏ qua DB khi honeypot', async () => {
  const { client, captures } = createConsultationsMockClient(() => ({
    error: null,
  }));

  const result = await createPublicConsultation(client, {
    fullName: 'Nguyễn Minh Anh',
    contact: '0909123456 | minh@example.com',
    content: 'Muốn hỏi lớp IELTS tối 2-4-6.',
    consent: true,
    honeypotTriggered: false,
  });

  assert.equal(result.accepted, true);
  assert.equal(result.status, 'new');
  assert.ok(!Number.isNaN(Date.parse(result.submitted_at)));

  assert.equal(captures.length, 1);
  assert.equal(captures[0]?.table, 'consult_requests');
  assert.equal(captures[0]?.op, 'insert');
  assert.equal(captures[0]?.calledSelectAfterInsert, false);
  assert.deepEqual(captures[0]?.payload, {
    full_name: 'Nguyễn Minh Anh',
    contact: '0909123456 | minh@example.com',
    content: 'Muốn hỏi lớp IELTS tối 2-4-6.',
    consent: true,
    status: 'new',
  });

  // Honeypot không đụng DB
  const { client: hpClient, captures: hpCaptures } = createConsultationsMockClient(
    () => ({ error: null })
  );
  const hpResult = await createPublicConsultation(hpClient, {
    fullName: '',
    contact: '',
    content: '',
    consent: true,
    honeypotTriggered: true,
  });
  assert.equal(hpResult.accepted, true);
  assert.equal(hpCaptures.length, 0);

  // Ánh xạ lỗi DB
  const { client: forbiddenClient } = createConsultationsMockClient(() => ({
    error: { code: '42501', message: 'permission denied' },
  }));
  await assert.rejects(
    () =>
      createPublicConsultation(forbiddenClient, {
        fullName: 'Nguyễn Minh',
        contact: '0909123456',
        content: 'Cần tư vấn',
        consent: true,
        honeypotTriggered: false,
      }),
    (err: unknown) =>
      err instanceof ConsultationServiceError && err.code === 'FORBIDDEN'
  );

  assert.equal(mapConsultationDbError({ code: '23514' }).code, 'VALIDATION_ERROR');
  assert.equal(mapConsultationDbError({ code: '99999' }).code, 'INTERNAL_ERROR');
});

test('rate limiter & IP extraction: giới hạn tần suất theo IP và tự mở lại sau cửa sổ', () => {
  resetConsultationRateLimitStore();

  const headers = new Headers({
    'x-forwarded-for': '203.0.113.10, 10.0.0.1',
    'x-real-ip': '10.0.0.2',
  });
  assert.equal(extractClientIp(headers), '203.0.113.10');
  assert.equal(
    extractClientIp(new Headers({ 'x-real-ip': '198.51.100.5' })),
    '198.51.100.5'
  );
  assert.equal(extractClientIp(new Headers()), 'unknown');

  const t0 = 1_700_000_000_000;
  for (let i = 0; i < CONSULTATION_RATE_LIMIT_MAX; i += 1) {
    const check = checkConsultationRateLimit('203.0.113.10', t0 + i * 100);
    assert.equal(check.allowed, true);
  }

  const blocked = checkConsultationRateLimit('203.0.113.10', t0 + 1000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  // IP khác vẫn được phép
  const otherIp = checkConsultationRateLimit('203.0.113.11', t0 + 1000);
  assert.equal(otherIp.allowed, true);

  // Sau cửa sổ 10 phút thì mở lại
  const afterWindow = checkConsultationRateLimit(
    '203.0.113.10',
    t0 + 10 * 60 * 1000 + 1
  );
  assert.equal(afterWindow.allowed, true);

  resetConsultationRateLimitStore();
});

test('POST /api/consultations handler: kiểm tra JSON lỗi, thiếu consent, honeypot và 429', async () => {
  resetConsultationRateLimitStore();

  const badJsonReq = new Request('http://localhost/api/consultations', {
    method: 'POST',
    headers: { 'x-forwarded-for': '192.0.2.1', 'content-type': 'application/json' },
    body: '{bad-json',
  });
  const badJsonRes = await postConsultationRoute(badJsonReq);
  assert.equal(badJsonRes.status, 400);
  const badJsonBody = await badJsonRes.json();
  assert.equal(badJsonBody.error.code, 'VALIDATION_ERROR');

  const noConsentReq = new Request('http://localhost/api/consultations', {
    method: 'POST',
    headers: { 'x-forwarded-for': '192.0.2.2', 'content-type': 'application/json' },
    body: JSON.stringify({
      full_name: 'Nguyễn Văn A',
      phone: '0909123456',
      content: 'Tư vấn IELTS',
      consent: false,
    }),
  });
  const noConsentRes = await postConsultationRoute(noConsentReq);
  assert.equal(noConsentRes.status, 400);
  const noConsentBody = await noConsentRes.json();
  assert.equal(noConsentBody.error.code, 'VALIDATION_ERROR');
  assert.equal(noConsentBody.error.field, 'consent');

  const honeypotReq = new Request('http://localhost/api/consultations', {
    method: 'POST',
    headers: { 'x-forwarded-for': '192.0.2.3', 'content-type': 'application/json' },
    body: JSON.stringify({
      full_name: 'Bot',
      phone: '0909123456',
      content: 'Spam',
      consent: true,
      website: 'https://spam.invalid',
    }),
  });
  const honeypotRes = await postConsultationRoute(honeypotReq);
  assert.equal(honeypotRes.status, 201);
  const honeypotBody = await honeypotRes.json();
  assert.equal(honeypotBody.data.accepted, true);
  assert.equal(honeypotBody.data.status, 'new');

  // Kiểm chứng vượt tần suất -> 429 + Retry-After
  for (let i = 0; i < CONSULTATION_RATE_LIMIT_MAX; i += 1) {
    const req = new Request('http://localhost/api/consultations', {
      method: 'POST',
      headers: { 'x-forwarded-for': '192.0.2.99', 'content-type': 'application/json' },
      body: JSON.stringify({ full_name: 'A' }),
    });
    await postConsultationRoute(req);
  }
  const limitedReq = new Request('http://localhost/api/consultations', {
    method: 'POST',
    headers: { 'x-forwarded-for': '192.0.2.99', 'content-type': 'application/json' },
    body: JSON.stringify({ full_name: 'A' }),
  });
  const limitedRes = await postConsultationRoute(limitedReq);
  assert.equal(limitedRes.status, 429);
  assert.ok(Number(limitedRes.headers.get('Retry-After')) > 0);
  const limitedBody = await limitedRes.json();
  assert.equal(limitedBody.error.code, 'RATE_LIMITED');

  resetConsultationRateLimitStore();
});

test('GL-50 & GL-51 hợp đồng tĩnh: ranh giới bảo mật, route công khai/nội bộ và giao diện /tu-van + /consultations', () => {
  assert.equal(CONSULTATIONS_SERVICE_STATUS, 'ready');

  const serviceSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/services/consultations.service.ts'),
    'utf8'
  );
  assert.doesNotMatch(serviceSource, /createAdminClient/);
  assert.doesNotMatch(serviceSource, /SUPABASE_SERVICE_ROLE_KEY/);

  // createPublicConsultation vẫn tuyệt đối không gọi .select() sau .insert()
  const publicFnStart = serviceSource.indexOf(
    'export async function createPublicConsultation'
  );
  assert.ok(publicFnStart >= 0);
  const publicFnBody = serviceSource.slice(publicFnStart);
  assert.doesNotMatch(publicFnBody, /\.select\(/);

  const routeSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/consultations/route.ts'),
    'utf8'
  );
  assert.match(routeSource, /createPublicClient/);
  assert.doesNotMatch(routeSource, /createAdminClient/);
  assert.doesNotMatch(routeSource, /export async function DELETE/);
  assert.match(routeSource, /listConsultations\(/);
  assert.match(routeSource, /Cache-Control', 'no-store'/);
  assert.doesNotMatch(routeSource, /apiNotImplemented/);

  const detailRouteSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/consultations/[id]/route.ts'),
    'utf8'
  );
  assert.doesNotMatch(detailRouteSource, /createAdminClient/);
  assert.doesNotMatch(detailRouteSource, /export async function DELETE/);
  assert.match(detailRouteSource, /getConsultationById\(/);
  assert.match(detailRouteSource, /updateConsultation\(/);
  assert.match(detailRouteSource, /Cache-Control', 'no-store'/);
  assert.doesNotMatch(detailRouteSource, /apiNotImplemented/);

  const pageSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/tu-van/page.tsx'),
    'utf8'
  );
  assert.doesNotMatch(pageSource, /Placeholder/i);
  assert.match(pageSource, /PublicConsultationForm/);
  assert.match(pageSource, /ChatWidget/);

  const formSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/consultations/PublicConsultationForm.tsx'),
    'utf8'
  );
  assert.match(formSource, /fetch\('\/api\/consultations'/);
  assert.match(formSource, /name="consent"/);
  assert.match(formSource, /name="website"/);
  assert.match(formSource, /Đã nhận yêu cầu tư vấn/);
  assert.match(formSource, /Chưa gửi được yêu cầu/);
  assert.match(formSource, /Chưa xác nhận được kết quả/);

  const dashboardPageSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/consultations/page.tsx'),
    'utf8'
  );
  assert.doesNotMatch(dashboardPageSource, /Placeholder/i);
  assert.match(dashboardPageSource, /ConsultationsWorkspace/);

  const detailViewSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/consultations/ConsultationDetailView.tsx'),
    'utf8'
  );
  assert.match(detailViewSource, /Yêu cầu vừa được người khác cập nhật/);
  assert.match(detailViewSource, /Sao chép ghi chú/);
  assert.match(detailViewSource, /Tải lại dữ liệu/);
  assert.match(detailViewSource, /Chưa lưu được thay đổi/);
  assert.match(detailViewSource, /Bỏ thay đổi chưa lưu\?/);
  assert.match(detailViewSource, /Tra cứu lớp còn chỗ/);
});

// ---------------------------------------------------------------------------
// GL-51: Xử lý yêu cầu tư vấn (S20.1 / S20.2)
// ---------------------------------------------------------------------------

interface InMemoryConsultDb {
  rows: ConsultRequest[];
  profiles: Array<{ id: string; full_name: string }>;
  client: SupabaseClient;
  lastUpdatePayload?: Record<string, unknown>;
}

function createInMemoryConsultClient(options: {
  rows: ConsultRequest[];
  profiles?: Array<{ id: string; full_name: string }>;
  profilesReadable?: boolean;
  updateError?: { code?: string; message?: string } | null;
  mutateBeforeUpdate?: () => void;
}): InMemoryConsultDb {
  const db: InMemoryConsultDb = {
    rows: options.rows.map((r) => ({ ...r })),
    profiles: options.profiles ? options.profiles.map((p) => ({ ...p })) : [],
    client: null as unknown as SupabaseClient,
  };

  const client = {
    from(table: string) {
      const filters: Array<{ op: 'eq' | 'in'; col: string; val: unknown }> = [];
      let mode: 'select' | 'update' = 'select';
      let updatePayload: Record<string, unknown> | undefined;
      const orderBys: Array<{ col: string; ascending: boolean }> = [];

      const run = () => {
        if (table === 'profiles') {
          if (options.profilesReadable === false) {
            return { data: [], error: null };
          }
          let list = [...db.profiles];
          for (const f of filters) {
            if (f.op === 'eq') {
              list = list.filter((p) => (p as Record<string, unknown>)[f.col] === f.val);
            } else if (f.op === 'in' && Array.isArray(f.val)) {
              list = list.filter((p) => f.val instanceof Array && f.val.includes((p as Record<string, unknown>)[f.col]));
            }
          }
          return { data: list, error: null };
        }

        if (table === 'consult_requests') {
          if (mode === 'update') {
            if (options.updateError) {
              return { data: null, error: options.updateError };
            }
            if (options.mutateBeforeUpdate) {
              options.mutateBeforeUpdate();
            }
            db.lastUpdatePayload = updatePayload;
            const matchIdx = db.rows.findIndex((row) =>
              filters.every((f) => {
                const record = row as unknown as Record<string, unknown>;
                if (f.op === 'eq') {
                  return record[f.col] === f.val;
                }
                return true;
              })
            );
            if (matchIdx === -1) {
              return { data: null, error: null };
            }
            const nextRow: ConsultRequest = {
              ...db.rows[matchIdx],
              ...(updatePayload as Partial<ConsultRequest>),
              updated_at: '2026-12-19T12:00:00.000Z',
            };
            db.rows[matchIdx] = nextRow;
            return { data: { ...nextRow }, error: null };
          }

          let list = db.rows.map((r) => ({ ...r }));
          for (const f of filters) {
            if (f.op === 'eq') {
              list = list.filter(
                (r) => (r as unknown as Record<string, unknown>)[f.col] === f.val
              );
            }
          }
          if (orderBys.length > 0) {
            list.sort((a, b) => {
              for (const o of orderBys) {
                const va = String((a as unknown as Record<string, unknown>)[o.col] ?? '');
                const vb = String((b as unknown as Record<string, unknown>)[o.col] ?? '');
                if (va !== vb) {
                  return o.ascending ? va.localeCompare(vb) : vb.localeCompare(va);
                }
              }
              return 0;
            });
          }
          return { data: list, error: null };
        }

        return { data: [], error: null };
      };

      const builder = {
        select() {
          return builder;
        },
        update(payload: Record<string, unknown>) {
          mode = 'update';
          updatePayload = payload;
          return builder;
        },
        eq(col: string, val: unknown) {
          filters.push({ op: 'eq', col, val });
          return builder;
        },
        in(col: string, val: unknown) {
          filters.push({ op: 'in', col, val });
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orderBys.push({ col, ascending: opts?.ascending !== false });
          return builder;
        },
        maybeSingle() {
          const result = run();
          if (result.error) {
            return Promise.resolve({ data: null, error: result.error });
          }
          if (Array.isArray(result.data)) {
            return Promise.resolve({ data: result.data[0] ?? null, error: null });
          }
          return Promise.resolve({ data: result.data, error: null });
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?:
            | ((value: { data: unknown; error: unknown }) => TResult1 | PromiseLike<TResult1>)
            | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return Promise.resolve(run()).then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
  };

  db.client = client as unknown as SupabaseClient;
  return db;
}

const ADVISOR_ACTOR: ConsultationActor = {
  id: '00000000-0000-4000-8000-0000000000a1',
  role: 'advisor',
  fullName: 'Nguyễn Thị Mai',
  isActive: true,
};

const OTHER_ADVISOR_ID = '00000000-0000-4000-8000-0000000000a2';

const ADMIN_ACTOR: ConsultationActor = {
  id: '00000000-0000-4000-8000-0000000000b1',
  role: 'admin',
  fullName: 'Quản trị viên',
  isActive: true,
};

const ACADEMIC_ACTOR: ConsultationActor = {
  id: '00000000-0000-4000-8000-0000000000c1',
  role: 'academic',
  fullName: 'Nhân viên học vụ',
  isActive: true,
};

const CASHIER_ACTOR: ConsultationActor = {
  id: '00000000-0000-4000-8000-0000000000d1',
  role: 'cashier',
  fullName: 'Thu ngân',
  isActive: true,
};

const INACTIVE_ADVISOR: ConsultationActor = {
  ...ADVISOR_ACTOR,
  isActive: false,
};

const SAMPLE_CONSULTS: ConsultRequest[] = [
  {
    id: '90000000-0000-4000-8000-000000000001',
    full_name: 'Trần Minh Khôi',
    contact: '0938123456',
    content: 'Hỏi lịch khai giảng lớp IELTS Foundation buổi tối.',
    consent: true,
    status: 'new',
    staff_note: null,
    handled_by: null,
    handled_at: null,
    created_at: '2026-12-18T10:00:00.000Z',
    updated_at: '2026-12-18T10:00:00.000Z',
  },
  {
    id: '90000000-0000-4000-8000-000000000002',
    full_name: 'Nguyễn Thu Thảo',
    contact: '0911222333 | thuthao@example.com',
    content: 'Bé 7 tuổi muốn tìm lớp Starters cuối tuần.',
    consent: true,
    status: 'processing',
    staff_note: 'Đã hẹn làm bài xếp lớp.',
    handled_by: ADVISOR_ACTOR.id,
    handled_at: '2026-12-18T11:00:00.000Z',
    created_at: '2026-12-18T09:00:00.000Z',
    updated_at: '2026-12-18T11:00:00.000Z',
  },
  {
    id: '90000000-0000-4000-8000-000000000003',
    full_name: 'Phạm Tuấn Anh',
    contact: '0977654321',
    content: 'Cần tư vấn khóa TOEIC 600+.',
    consent: true,
    status: 'done',
    staff_note: 'Đã gửi lộ trình.',
    handled_by: OTHER_ADVISOR_ID,
    handled_at: '2026-12-17T14:00:00.000Z',
    created_at: '2026-12-17T08:00:00.000Z',
    updated_at: '2026-12-17T14:00:00.000Z',
  },
  {
    id: '90000000-0000-4000-8000-000000000004',
    full_name: 'Lê Ngọc Diệp',
    contact: 'diep.le@example.com',
    content: 'Hỏi lớp tiếng Anh thương mại.',
    consent: true,
    status: 'closed',
    staff_note: 'Chương trình tạm ngừng tuyển.',
    handled_by: ADVISOR_ACTOR.id,
    handled_at: '2026-12-16T16:00:00.000Z',
    created_at: '2026-12-16T07:00:00.000Z',
    updated_at: '2026-12-16T16:00:00.000Z',
  },
];

test('GL-51 helpers: formatConsultationCode, parseConsultStatusFilter & validateUpdateConsultationPayload', () => {
  assert.deepEqual(CONSULT_STATUSES, ['new', 'processing', 'done', 'closed']);
  assert.equal(isConsultStatus('new'), true);
  assert.equal(isConsultStatus('invalid'), false);
  assert.equal(
    formatConsultationCode('90000000-0000-4000-8000-000000000001'),
    'YC-90000000'
  );

  assert.deepEqual(parseConsultStatusFilter(null), { ok: true, value: undefined });
  assert.deepEqual(parseConsultStatusFilter('all'), { ok: true, value: undefined });
  assert.deepEqual(parseConsultStatusFilter('PROCESSING'), {
    ok: true,
    value: 'processing',
  });
  assert.deepEqual(parseConsultStatusFilter('unknown'), { ok: false });

  const validBoth = validateUpdateConsultationPayload({
    status: 'processing',
    staff_note: '  Đã gọi xác nhận lịch  ',
    expected_updated_at: '2026-12-18T10:00:00.000Z',
    handled_by: 'spoofed-id',
    consent: false,
  });
  assert.equal(validBoth.ok, true);
  if (validBoth.ok) {
    assert.deepEqual(validBoth.data, {
      status: 'processing',
      staffNote: 'Đã gọi xác nhận lịch',
      expectedUpdatedAt: '2026-12-18T10:00:00.000Z',
    });
  }

  const clearNote = validateUpdateConsultationPayload({
    staffNote: '   ',
  });
  assert.equal(clearNote.ok, true);
  if (clearNote.ok) {
    assert.deepEqual(clearNote.data, { staffNote: null });
  }

  assert.equal(validateUpdateConsultationPayload({}).ok, false);
  assert.equal(validateUpdateConsultationPayload([]).ok, false);

  const badStatus = validateUpdateConsultationPayload({ status: 'pending' });
  assert.equal(badStatus.ok, false);
  if (!badStatus.ok) {
    assert.equal(badStatus.field, 'status');
  }

  const tooLongNote = validateUpdateConsultationPayload({
    staff_note: 'a'.repeat(MAX_STAFF_NOTE_LENGTH + 1),
  });
  assert.equal(tooLongNote.ok, false);
  if (!tooLongNote.ok) {
    assert.equal(tooLongNote.field, 'staff_note');
  }

  const badTimestamp = validateUpdateConsultationPayload({
    status: 'done',
    expected_updated_at: 'not-a-date',
  });
  assert.equal(badTimestamp.ok, false);
  if (!badTimestamp.ok) {
    assert.equal(badTimestamp.field, 'expected_updated_at');
  }
});

test('GL-51 listConsultations & getConsultationById: phân quyền, lọc, tìm kiếm, phân trang và tên người xử lý', async () => {
  const db = createInMemoryConsultClient({
    rows: SAMPLE_CONSULTS,
    profiles: [
      { id: ADVISOR_ACTOR.id, full_name: ADVISOR_ACTOR.fullName },
      { id: OTHER_ADVISOR_ID, full_name: 'Trần Tư Vấn 2' },
    ],
  });

  // Academic, Cashier & tài khoản bị khóa bị chặn (TC25)
  for (const denied of [ACADEMIC_ACTOR, CASHIER_ACTOR, INACTIVE_ADVISOR]) {
    await assert.rejects(
      () => listConsultations(db.client, denied, { page: 1, pageSize: 10 }),
      (err: unknown) =>
        err instanceof ConsultationServiceError && err.code === 'FORBIDDEN'
    );
    await assert.rejects(
      () => getConsultationById(db.client, denied, SAMPLE_CONSULTS[0].id),
      (err: unknown) =>
        err instanceof ConsultationServiceError && err.code === 'FORBIDDEN'
    );
  }

  // Admin xem được toàn bộ kèm tên người xử lý khác từ profiles
  const adminList = await listConsultations(db.client, ADMIN_ACTOR, {
    page: 1,
    pageSize: 2,
  });
  assert.equal(adminList.summary.totalAll, 4);
  assert.deepEqual(adminList.summary.byStatus, {
    new: 1,
    processing: 1,
    done: 1,
    closed: 1,
  });
  assert.equal(adminList.pagination.total, 4);
  assert.equal(adminList.pagination.totalPages, 2);
  assert.equal(adminList.items.length, 2);
  assert.equal(adminList.items[0]?.request_code, 'YC-90000000');

  const otherDetail = await getConsultationById(
    db.client,
    ADMIN_ACTOR,
    SAMPLE_CONSULTS[2].id
  );
  assert.equal(otherDetail.handled_by_name, 'Trần Tư Vấn 2');

  // Advisor vẫn hoạt động bình thường khi RLS không trả hồ sơ của advisor khác
  const advisorDb = createInMemoryConsultClient({
    rows: SAMPLE_CONSULTS,
    profiles: [{ id: ADVISOR_ACTOR.id, full_name: ADVISOR_ACTOR.fullName }],
    profilesReadable: false,
  });
  const advisorFiltered = await listConsultations(
    advisorDb.client,
    ADVISOR_ACTOR,
    { page: 1, pageSize: 10, status: 'processing' }
  );
  assert.equal(advisorFiltered.items.length, 1);
  assert.equal(advisorFiltered.items[0]?.handled_by_name, ADVISOR_ACTOR.fullName);

  const advisorOtherDetail = await getConsultationById(
    advisorDb.client,
    ADVISOR_ACTOR,
    SAMPLE_CONSULTS[2].id
  );
  assert.equal(advisorOtherDetail.handled_by_name, null);

  // Tìm kiếm theo tên, liên hệ và mã YC không có gạch nối
  const bySearch = await listConsultations(db.client, ADVISOR_ACTOR, {
    page: 1,
    pageSize: 10,
    search: 'YC90000000',
  });
  assert.equal(bySearch.items.length, 4);

  const byEmail = await listConsultations(db.client, ADVISOR_ACTOR, {
    page: 1,
    pageSize: 10,
    search: 'thuthao@example.com',
  });
  assert.equal(byEmail.items.length, 1);
  assert.equal(byEmail.items[0]?.id, SAMPLE_CONSULTS[1].id);

  // NOT_FOUND khi ID không tồn tại
  await assert.rejects(
    () =>
      getConsultationById(
        db.client,
        ADVISOR_ACTOR,
        '90000000-0000-4000-8000-000000009999'
      ),
    (err: unknown) =>
      err instanceof ConsultationServiceError && err.code === 'NOT_FOUND'
  );
});

test('GL-51 updateConsultation: chỉ Advisor cập nhật, khóa lạc quan 409 CONFLICT và ghi handled_by/handled_at (AU06, TC25, TC26)', async () => {
  const db = createInMemoryConsultClient({
    rows: SAMPLE_CONSULTS,
  });

  // Admin, Academic, Cashier & tài khoản bị khóa bị chặn (AU06, BR17)
  for (const denied of [
    ADMIN_ACTOR,
    ACADEMIC_ACTOR,
    CASHIER_ACTOR,
    INACTIVE_ADVISOR,
  ]) {
    await assert.rejects(
      () =>
        updateConsultation(db.client, denied, SAMPLE_CONSULTS[0].id, {
          status: 'processing',
        }),
      (err: unknown) =>
        err instanceof ConsultationServiceError && err.code === 'FORBIDDEN'
    );
  }

  // Advisor cập nhật thành công trạng thái và ghi chú
  const updated = await updateConsultation(
    db.client,
    ADVISOR_ACTOR,
    SAMPLE_CONSULTS[0].id,
    {
      status: 'processing',
      staffNote: 'Đã gọi lúc 9h, gửi lịch học IELTS tối.',
      expectedUpdatedAt: SAMPLE_CONSULTS[0].updated_at,
    }
  );
  assert.equal(updated.status, 'processing');
  assert.equal(updated.staff_note, 'Đã gọi lúc 9h, gửi lịch học IELTS tối.');
  assert.equal(updated.handled_by, ADVISOR_ACTOR.id);
  assert.equal(updated.handled_by_name, ADVISOR_ACTOR.fullName);
  assert.ok(updated.handled_at && !Number.isNaN(Date.parse(updated.handled_at)));

  // Cập nhật lại với expectedUpdatedAt cũ -> CONFLICT (409)
  await assert.rejects(
    () =>
      updateConsultation(db.client, ADVISOR_ACTOR, SAMPLE_CONSULTS[0].id, {
        status: 'done',
        expectedUpdatedAt: SAMPLE_CONSULTS[0].updated_at,
      }),
    (err: unknown) =>
      err instanceof ConsultationServiceError &&
      err.code === 'CONFLICT' &&
      err.overrideMessage === 'Yêu cầu vừa được người khác cập nhật'
  );

  // Mô phỏng race condition ngay trước lệnh UPDATE -> vẫn trả CONFLICT
  const raceDb = createInMemoryConsultClient({
    rows: SAMPLE_CONSULTS,
    mutateBeforeUpdate: () => {
      raceDb.rows[0].updated_at = '2026-12-19T11:59:59.000Z';
    },
  });
  await assert.rejects(
    () =>
      updateConsultation(raceDb.client, ADVISOR_ACTOR, SAMPLE_CONSULTS[0].id, {
        status: 'done',
        expectedUpdatedAt: SAMPLE_CONSULTS[0].updated_at,
      }),
    (err: unknown) =>
      err instanceof ConsultationServiceError && err.code === 'CONFLICT'
  );

  // NOT_FOUND
  await assert.rejects(
    () =>
      updateConsultation(
        db.client,
        ADVISOR_ACTOR,
        '90000000-0000-4000-8000-000000009999',
        { status: 'done' }
      ),
    (err: unknown) =>
      err instanceof ConsultationServiceError && err.code === 'NOT_FOUND'
  );

  // Ánh xạ lỗi DB theo ngữ cảnh update/read
  assert.equal(mapConsultationDbError({ code: '42501' }, 'update').code, 'FORBIDDEN');
  assert.equal(mapConsultationDbError({ code: 'PGRST116' }, 'read').code, 'NOT_FOUND');
});

test('GL-51 UI helpers: buildSavedNotice, buildPaginationFallbackNotice, contact parts & validation', () => {
  const sampleItem = {
    request_code: 'YC-90000000',
    full_name: 'Trần Khánh An',
    status: 'processing' as const,
  };

  const keptFilterNotice = buildSavedNotice(sampleItem, 'all');
  assert.equal(keptFilterNotice.leftActiveFilter, false);
  assert.equal(keptFilterNotice.title, 'Đã lưu YC-90000000 · Đang xử lý');

  const leftFilterNotice = buildSavedNotice(sampleItem, 'new');
  assert.equal(leftFilterNotice.leftActiveFilter, true);
  assert.equal(
    leftFilterNotice.message,
    'Yêu cầu của Trần Khánh An không còn trong bộ lọc “Mới”.'
  );

  const fallback = buildPaginationFallbackNotice(sampleItem, 'new', 3, 2, 1);
  assert.equal(fallback.title, 'YC-90000000 đã chuyển sang Đang xử lý');
  assert.equal(
    fallback.message,
    'Bộ lọc Mới còn 3 yêu cầu. Bạn đã về trang 1 vì trang 2 không còn kết quả.'
  );

  assert.deepEqual(
    formatConsultationContactParts('0909123456 | minh@example.com'),
    {
      phone: '0909123456',
      email: 'minh@example.com',
      raw: '0909123456 | minh@example.com',
    }
  );
  assert.deepEqual(formatConsultationContactParts('khach@example.com'), {
    phone: null,
    email: 'khach@example.com',
    raw: 'khach@example.com',
  });
  assert.deepEqual(formatConsultationContactParts('0938123456'), {
    phone: '0938123456',
    email: null,
    raw: '0938123456',
  });

  assert.equal(validateStaffNoteClient('Ghi chú ngắn'), null);
  assert.ok(validateStaffNoteClient('x'.repeat(2001)));
  assert.equal(getEmptyFilterTitle('new', false), 'Không có yêu cầu mới');
  assert.equal(
    getEmptyFilterTitle('new', true),
    'Không tìm thấy yêu cầu phù hợp'
  );
  assert.equal(formatDateTimeVi(null), '—');
  assert.ok(formatDateTimeVi('2026-12-18T10:00:00.000Z').includes('2026'));
});
