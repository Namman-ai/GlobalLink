import './register-alias.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    return;
  }
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const idx = trimmed.indexOf('=');
    if (idx <= 0) {
      continue;
    }
    const key = trimmed.slice(0, idx).trim();
    const rawValue = trimmed.slice(idx + 1).trim();
    const value = rawValue.replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function main() {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.log(
      '[GL-50 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const {
    ConsultationServiceError,
    createPublicConsultation,
    getConsultationById,
    listConsultations,
    updateConsultation,
    validateCreateConsultationPayload,
  } = await import('../src/services/consultations.service.ts');
  const { DEFAULT_SEED_PASSWORD, SEED_ACCOUNTS } = await import(
    '../scripts/seed-data.mjs'
  );

  const anon = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const testName = `GL50 Guest ${stamp}`;
  const testPhone = '0909888777';
  const testEmail = `gl50-${stamp}@example.com`;
  const testContent = `Yêu cầu tư vấn kiểm thử live GL-50 (${stamp}).`;
  const createdIds = [];

  try {
    // 1. Tạo yêu cầu hợp lệ qua anon client
    const validation = validateCreateConsultationPayload({
      full_name: testName,
      phone: testPhone,
      email: testEmail,
      content: testContent,
      consent: true,
    });
    assert.equal(validation.ok, true);
    if (!validation.ok) {
      throw new Error('Validation failed unexpectedly');
    }

    const submission = await createPublicConsultation(anon, validation.data);
    assert.equal(submission.accepted, true);
    assert.equal(submission.status, 'new');

    // Đối chiếu bản ghi bằng service_role
    const { data: rows, error: fetchErr } = await admin
      .from('consult_requests')
      .select('id, full_name, contact, content, consent, status, staff_note, handled_by, handled_at')
      .eq('full_name', testName);

    assert.ifError(fetchErr);
    assert.equal(rows?.length, 1);
    const saved = rows[0];
    createdIds.push(saved.id);

    assert.equal(saved.contact, `${testPhone} | ${testEmail}`);
    assert.equal(saved.content, testContent);
    assert.equal(saved.consent, true);
    assert.equal(saved.status, 'new');
    assert.equal(saved.staff_note, null);
    assert.equal(saved.handled_by, null);
    assert.equal(saved.handled_at, null);

    // 2. anon không được phép SELECT từ consult_requests
    const anonSelect = await anon.from('consult_requests').select('id');
    assert.ok(anonSelect.error, 'anon không được phép SELECT consult_requests');

    // 3. anon bị RLS/CHECK chặn khi gửi consent = false, status != 'new', hoặc chèn staff_note
    const badConsent = await anon.from('consult_requests').insert({
      full_name: `GL50 Bad Consent ${stamp}`,
      contact: '0909111222',
      content: 'Test consent false',
      consent: false,
      status: 'new',
    });
    assert.ok(badConsent.error, 'Phải chặn consent = false ở DB/RLS');

    const badStatus = await anon.from('consult_requests').insert({
      full_name: `GL50 Bad Status ${stamp}`,
      contact: '0909111222',
      content: 'Test status done',
      consent: true,
      status: 'done',
    });
    assert.ok(badStatus.error, 'Phải chặn status != new từ anon');

    const badNote = await anon.from('consult_requests').insert({
      full_name: `GL50 Bad Note ${stamp}`,
      contact: '0909111222',
      content: 'Test staff_note',
      consent: true,
      status: 'new',
      staff_note: 'injected',
    });
    assert.ok(badNote.error, 'Phải chặn staff_note != null từ anon');

    // 4. Honeypot không ghi vào DB
    const hpValidation = validateCreateConsultationPayload({
      full_name: `GL50 Honeypot ${stamp}`,
      phone: '0909111222',
      content: 'Spam',
      consent: true,
      website: 'https://bot.example',
    });
    assert.equal(hpValidation.ok, true);
    if (hpValidation.ok) {
      await createPublicConsultation(anon, hpValidation.data);
    }
    const { data: hpRows } = await admin
      .from('consult_requests')
      .select('id')
      .eq('full_name', `GL50 Honeypot ${stamp}`);
    assert.equal(hpRows?.length ?? 0, 0);

    console.log('[GL-50 Live] Toàn bộ kiểm thử live GL-50 trên Supabase ĐẠT.');

    // 5. Kiểm thử live GL-51 (S20): phân quyền, cập nhật trạng thái/ghi chú & khóa lạc quan
    async function signInSeedRole(role) {
      const seedAccount = SEED_ACCOUNTS.find((a) => a.role === role);
      if (!seedAccount) {
        return null;
      }
      const client = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await client.auth.signInWithPassword({
        email: seedAccount.email,
        password: process.env.SEED_DEFAULT_PASSWORD || DEFAULT_SEED_PASSWORD,
      });
      if (error || !data.user) {
        return null;
      }
      const { data: profile } = await client
        .from('profiles')
        .select('id, full_name, role, is_active')
        .eq('id', data.user.id)
        .maybeSingle();
      if (!profile) {
        return null;
      }
      return {
        client,
        actor: {
          id: profile.id,
          role: profile.role,
          fullName: profile.full_name,
          isActive: profile.is_active === true,
        },
      };
    }

    const advisorSession = await signInSeedRole('advisor');
    const adminSession = await signInSeedRole('admin');
    const academicSession = await signInSeedRole('academic');
    const cashierSession = await signInSeedRole('cashier');

    if (!advisorSession || !adminSession || !academicSession || !cashierSession) {
      console.log(
        '[GL-51 Live] Bỏ qua phần kiểm thử phiên nội bộ vì thiếu tài khoản mẫu (chạy npm run seed trước).'
      );
      return;
    }

    // 5a. Advisor xem danh sách, chi tiết và cập nhật qua 4 trạng thái
    const advisorList = await listConsultations(
      advisorSession.client,
      advisorSession.actor,
      { page: 1, pageSize: 50, search: testName }
    );
    assert.equal(advisorList.items.length, 1);
    assert.equal(advisorList.items[0].id, saved.id);

    const initialDetail = await getConsultationById(
      advisorSession.client,
      advisorSession.actor,
      saved.id
    );
    const staleTimestamp = initialDetail.updated_at;

    const processingRes = await updateConsultation(
      advisorSession.client,
      advisorSession.actor,
      saved.id,
      {
        status: 'processing',
        staffNote: 'Đã liên hệ khách qua điện thoại.',
        expectedUpdatedAt: staleTimestamp,
      }
    );
    assert.equal(processingRes.status, 'processing');
    assert.equal(processingRes.handled_by, advisorSession.actor.id);
    assert.ok(processingRes.handled_at);

    // Kiểm tra khóa lạc quan với updated_at cũ
    await assert.rejects(
      () =>
        updateConsultation(
          advisorSession.client,
          advisorSession.actor,
          saved.id,
          {
            status: 'done',
            expectedUpdatedAt: staleTimestamp,
          }
        ),
      (err) => err instanceof ConsultationServiceError && err.code === 'CONFLICT'
    );

    const doneRes = await updateConsultation(
      advisorSession.client,
      advisorSession.actor,
      saved.id,
      {
        status: 'done',
        staffNote: 'Đã gửi lịch khai giảng và học phí.',
        expectedUpdatedAt: processingRes.updated_at,
      }
    );
    assert.equal(doneRes.status, 'done');

    const closedRes = await updateConsultation(
      advisorSession.client,
      advisorSession.actor,
      saved.id,
      {
        status: 'closed',
        expectedUpdatedAt: doneRes.updated_at,
      }
    );
    assert.equal(closedRes.status, 'closed');

    // 5b. Admin chỉ xem được (thấy tên người xử lý), bị chặn cập nhật ở service và RLS (AU06, TC25)
    const adminDetail = await getConsultationById(
      adminSession.client,
      adminSession.actor,
      saved.id
    );
    assert.equal(adminDetail.status, 'closed');
    assert.equal(adminDetail.handled_by_name, advisorSession.actor.fullName);

    await assert.rejects(
      () =>
        updateConsultation(adminSession.client, adminSession.actor, saved.id, {
          status: 'processing',
        }),
      (err) => err instanceof ConsultationServiceError && err.code === 'FORBIDDEN'
    );

    const adminDirectUpdate = await adminSession.client
      .from('consult_requests')
      .update({ status: 'processing' })
      .eq('id', saved.id)
      .select('id');
    assert.equal(adminDirectUpdate.data?.length ?? 0, 0);

    // 5c. Academic và Cashier bị chặn ở service và RLS (TC25)
    for (const deniedSession of [academicSession, cashierSession]) {
      await assert.rejects(
        () =>
          listConsultations(deniedSession.client, deniedSession.actor, {
            page: 1,
            pageSize: 10,
          }),
        (err) =>
          err instanceof ConsultationServiceError && err.code === 'FORBIDDEN'
      );
      const rlsRead = await deniedSession.client
        .from('consult_requests')
        .select('id')
        .eq('id', saved.id);
      assert.equal(rlsRead.data?.length ?? 0, 0);
    }

    console.log('[GL-51 Live] Toàn bộ kiểm thử live GL-51 trên Supabase ĐẠT.');
  } finally {
    if (createdIds.length > 0) {
      await admin.from('consult_requests').delete().in('id', createdIds);
    }
  }
}

main().catch((err) => {
  console.error('[GL-50 Live] Lỗi:', err);
  process.exitCode = 1;
});
