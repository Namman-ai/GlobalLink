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
  ConsultationServiceError,
  checkConsultationRateLimit,
  composeConsultationContact,
  createPublicConsultation,
  extractClientIp,
  isHoneypotTriggered,
  isValidConsultationEmail,
  isValidConsultationPhone,
  mapConsultationDbError,
  resetConsultationRateLimitStore,
  validateCreateConsultationPayload,
} from '@/services/consultations.service';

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

test('GL-50 hợp đồng tĩnh: ranh giới bảo mật, route công khai và giao diện /tu-van', () => {
  assert.equal(CONSULTATIONS_SERVICE_STATUS, 'public_ready');

  const serviceSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/services/consultations.service.ts'),
    'utf8'
  );
  assert.doesNotMatch(serviceSource, /createAdminClient/);
  assert.doesNotMatch(serviceSource, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(serviceSource, /\.select\(/);

  const routeSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/consultations/route.ts'),
    'utf8'
  );
  assert.match(routeSource, /createPublicClient/);
  assert.doesNotMatch(routeSource, /createAdminClient/);
  assert.doesNotMatch(routeSource, /export async function DELETE/);
  assert.match(routeSource, /apiNotImplemented\('GET \/api\/consultations'\)/);

  const detailRouteSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/consultations/[id]/route.ts'),
    'utf8'
  );
  assert.match(detailRouteSource, /apiNotImplemented\(`GET \/api\/consultations\/\$\{id\}`\)/);
  assert.match(detailRouteSource, /apiNotImplemented\(`PATCH \/api\/consultations\/\$\{id\}`\)/);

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
});
