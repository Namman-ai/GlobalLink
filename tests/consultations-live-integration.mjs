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

  const { createPublicConsultation, validateCreateConsultationPayload } =
    await import('../src/services/consultations.service.ts');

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
