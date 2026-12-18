import './register-alias.mjs';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_SEED_PASSWORD,
  SEED_ACCOUNTS,
  SEED_IDS,
} from '../scripts/seed-data.mjs';
import { loadEnvFiles, runSeed } from '../scripts/seed.mjs';

async function main() {
  loadEnvFiles();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const seedPassword =
    process.env.SEED_DEFAULT_PASSWORD || DEFAULT_SEED_PASSWORD;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.log(
      '[GL-52 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Chạy seed 2 lần liên tiếp để xác minh idempotency trên Supabase thật
  const firstRun = await runSeed({ admin, password: seedPassword });
  assert.equal(firstRun.accounts.length, 4);

  const secondRun = await runSeed({ admin, password: seedPassword });
  assert.equal(secondRun.counts.classesInserted, 0);
  assert.equal(secondRun.counts.enrollmentsInserted, 0);
  assert.equal(secondRun.counts.paymentsInserted, 0);

  // 2. Đăng nhập thử cả 4 tài khoản mẫu và xác minh hồ sơ profiles khớp vai trò
  let cashierClient = null;
  for (const account of SEED_ACCOUNTS) {
    const client = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.signInWithPassword({
      email: account.email,
      password: seedPassword,
    });
    assert.ifError(error);
    assert.ok(data.user?.id, `Đăng nhập thất bại cho ${account.email}`);

    const { data: profile, error: profileErr } = await client
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', data.user.id)
      .single();
    assert.ifError(profileErr);
    assert.equal(profile.role, account.role);
    assert.equal(profile.is_active, true);

    if (account.role === 'cashier') {
      cashierClient = client;
    }
  }

  // 3. Kiểm tra 2 view công khai cho chatbot bằng anon client
  const anonClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: publicCourses, error: coursesErr } = await anonClient
    .from('public_courses')
    .select('id, code');
  assert.ifError(coursesErr);
  assert.equal(publicCourses?.length, 8);

  const { data: openClasses, error: classesErr } = await anonClient
    .from('public_open_classes')
    .select('class_id, code');
  assert.ifError(classesErr);
  assert.equal(openClasses?.length, 5);

  // 4. Kiểm tra view enrollment_balances khớp ví dụ SRS §2.5.2 (5.400.000 - 2.000.000 = 3.400.000)
  assert.ok(cashierClient);
  const { data: balanceRow, error: balanceErr } = await cashierClient
    .from('enrollment_balances')
    .select('amount_due, total_paid, balance')
    .eq('enrollment_id', SEED_IDS.enrollments.e001)
    .single();
  assert.ifError(balanceErr);
  assert.equal(Number(balanceRow.amount_due), 5_400_000);
  assert.equal(Number(balanceRow.total_paid), 2_000_000);
  assert.equal(Number(balanceRow.balance), 3_400_000);

  console.log(
    '[GL-52 Live] Đã xác minh seed idempotent, đăng nhập 4 tài khoản mẫu và dữ liệu các view ĐẠT.'
  );
}

main().catch((err) => {
  console.error('[GL-52 Live] Lỗi:', err);
  process.exitCode = 1;
});
