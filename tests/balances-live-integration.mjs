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

async function createAuthUserWithProfile(
  admin,
  email,
  password,
  fullName,
  role,
  isActive
) {
  const { data: userData, error: userErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (userErr || !userData.user) {
    throw new Error(`Không tạo được user test (${email}): ${userErr?.message}`);
  }
  const userId = userData.user.id;
  const { error: profileErr } = await admin.from('profiles').insert({
    id: userId,
    full_name: fullName,
    role,
    is_active: isActive,
  });
  if (profileErr) {
    await admin.auth.admin.deleteUser(userId);
    throw profileErr;
  }
  return userId;
}

async function signInAs(supabaseUrl, anonKey, email, password) {
  const client = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) {
    throw new Error(`Không đăng nhập được (${email}): ${error.message}`);
  }
  return client;
}

async function main() {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.log(
      '[GL-42 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY (cấu hình trong môi trường hoặc .env.local).'
    );
    return;
  }

  const {
    BalanceServiceError,
    getEnrollmentBalanceById,
    listBalances,
  } = await import('@/services/balances.service');
  const { createPaymentWithChecks } = await import('@/services/payments.service');

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const password = `Gl42!Pass${stamp}`;
  const emails = {
    cashier: `gl42-cashier-${stamp}@example.com`,
    advisor: `gl42-advisor-${stamp}@example.com`,
    academic: `gl42-academic-${stamp}@example.com`,
    admin: `gl42-admin-${stamp}@example.com`,
    inactive: `gl42-inactive-${stamp}@example.com`,
  };

  const created = {
    userIds: [],
    programId: null,
    courseId: null,
    teacherId: null,
    classId: null,
    studentId: null,
    enrollmentId: null,
  };

  try {
    created.userIds.push(
      await createAuthUserWithProfile(admin, emails.cashier, password, 'GL42 Cashier', 'cashier', true),
      await createAuthUserWithProfile(admin, emails.advisor, password, 'GL42 Advisor', 'advisor', true),
      await createAuthUserWithProfile(admin, emails.academic, password, 'GL42 Academic', 'academic', true),
      await createAuthUserWithProfile(admin, emails.admin, password, 'GL42 Admin', 'admin', true),
      await createAuthUserWithProfile(admin, emails.inactive, password, 'GL42 Inactive', 'cashier', false)
    );

    const { data: prog, error: progErr } = await admin
      .from('programs')
      .insert({ name: `GL42 Program ${stamp}`, is_active: true })
      .select('id')
      .single();
    if (progErr) throw progErr;
    created.programId = prog.id;

    const { data: course, error: courseErr } = await admin
      .from('courses')
      .insert({
        program_id: created.programId,
        code: `GL42-${stamp}`,
        name: `GL42 Course ${stamp}`,
        level: 'Foundation',
        duration_weeks: 10,
        list_price: 6_000_000,
        is_active: true,
      })
      .select('id')
      .single();
    if (courseErr) throw courseErr;
    created.courseId = course.id;

    const { data: teacher, error: teacherErr } = await admin
      .from('teachers')
      .insert({ full_name: `GL42 Teacher ${stamp}`, is_active: true })
      .select('id')
      .single();
    if (teacherErr) throw teacherErr;
    created.teacherId = teacher.id;

    const { data: cls, error: clsErr } = await admin
      .from('classes')
      .insert({
        code: `GL42-CLS-${stamp}`,
        course_id: created.courseId,
        teacher_id: created.teacherId,
        start_date: '2027-02-01',
        max_students: 10,
        status: 'enrolling',
      })
      .select('id')
      .single();
    if (clsErr) throw clsErr;
    created.classId = cls.id;

    const { data: stu, error: stuErr } = await admin
      .from('students')
      .insert({
        student_code: `HV-GL42-${stamp}`,
        full_name: `GL42 Student ${stamp}`,
        date_of_birth: '2000-01-01',
        phone: '0912000042',
      })
      .select('id')
      .single();
    if (stuErr) throw stuErr;
    created.studentId = stu.id;

    const advisorId = created.userIds[1];
    const { data: enr, error: enrErr } = await admin
      .from('enrollments')
      .insert({
        student_id: created.studentId,
        class_id: created.classId,
        applied_fee: 6_000_000,
        discount_percent: 10,
        amount_due: 5_400_000,
        created_by: advisorId,
      })
      .select('id')
      .single();
    if (enrErr) throw enrErr;
    created.enrollmentId = enr.id;

    const cashierClient = await signInAs(supabaseUrl, anonKey, emails.cashier, password);
    const advisorClient = await signInAs(supabaseUrl, anonKey, emails.advisor, password);
    const academicClient = await signInAs(supabaseUrl, anonKey, emails.academic, password);
    const adminClient = await signInAs(supabaseUrl, anonKey, emails.admin, password);
    const inactiveClient = await signInAs(supabaseUrl, anonKey, emails.inactive, password);

    // 1. Vai trò bị chặn: academic, admin, inactive
    for (const [label, client] of [
      ['academic', academicClient],
      ['admin', adminClient],
      ['inactive', inactiveClient],
    ]) {
      await assert.rejects(
        () => listBalances(client, { page: 1, pageSize: 10 }),
        (err) => err instanceof BalanceServiceError && err.code === 'FORBIDDEN',
        `${label} phải bị từ chối listBalances`
      );
    }

    // 2. Tư vấn đọc được công nợ nhưng payments === null (AU04/AU05)
    const advDetail = await getEnrollmentBalanceById(advisorClient, created.enrollmentId);
    assert.equal(advDetail.role, 'advisor');
    assert.equal(advDetail.amount_due, 5_400_000);
    assert.equal(advDetail.balance, 5_400_000);
    assert.equal(advDetail.payment_status, 'unpaid');
    assert.equal(advDetail.payments, null);

    // 3. Thu ngân lập phiếu thu -> công nợ cập nhật tức thì (FR10 / TC16)
    await createPaymentWithChecks(cashierClient, {
      enrollmentId: created.enrollmentId,
      amount: 2_000_000,
      method: 'bank_transfer',
      note: 'GL42 live test payment 1',
    });

    const afterPay = await getEnrollmentBalanceById(cashierClient, created.enrollmentId);
    assert.equal(afterPay.total_paid, 2_000_000);
    assert.equal(afterPay.balance, 3_400_000);
    assert.equal(afterPay.payment_status, 'partial');
    assert.equal(afterPay.payments?.length, 1);

    const listRes = await listBalances(cashierClient, {
      page: 1,
      pageSize: 10,
      studentId: created.studentId,
    });
    assert.equal(listRes.students.length, 1);
    assert.equal(listRes.students[0].total_balance, 3_400_000);
    assert.equal(listRes.student_info?.student_code, `HV-GL42-${stamp}`);

    console.log('[GL-42 Live] Đã kiểm chứng toàn bộ luồng tra cứu công nợ và phân quyền trên Supabase.');
  } finally {
    if (created.enrollmentId) {
      await admin.from('payments').delete().eq('enrollment_id', created.enrollmentId);
      await admin.from('enrollments').delete().eq('id', created.enrollmentId);
    }
    if (created.studentId) {
      await admin.from('students').delete().eq('id', created.studentId);
    }
    if (created.classId) {
      await admin.from('classes').delete().eq('id', created.classId);
    }
    if (created.teacherId) {
      await admin.from('teachers').delete().eq('id', created.teacherId);
    }
    if (created.courseId) {
      await admin.from('courses').delete().eq('id', created.courseId);
    }
    if (created.programId) {
      await admin.from('programs').delete().eq('id', created.programId);
    }
    for (const userId of created.userIds) {
      await admin.from('profiles').delete().eq('id', userId);
      await admin.auth.admin.deleteUser(userId);
    }
  }
}

main().catch((err) => {
  console.error('[GL-42 Live] Thất bại:', err);
  process.exit(1);
});
