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

async function main() {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.log(
      '[GL-41 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY (cấu hình trong môi trường hoặc .env.local).'
    );
    return;
  }

  const {
    createPaymentWithChecks,
    getPaymentById,
    listPaymentsWithDetails,
    PaymentServiceError,
  } = await import('@/services/payments.service');

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const password = `Gl41!Pass${stamp}`;
  const emails = {
    cashier1: `gl41-cashier1-${stamp}@example.com`,
    cashier2: `gl41-cashier2-${stamp}@example.com`,
    inactiveCashier: `gl41-inactive-${stamp}@example.com`,
    advisor: `gl41-advisor-${stamp}@example.com`,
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
    const cashier1Id = await createAuthUserWithProfile(
      admin,
      emails.cashier1,
      password,
      'GL41 Cashier 1',
      'cashier',
      true
    );
    const cashier2Id = await createAuthUserWithProfile(
      admin,
      emails.cashier2,
      password,
      'GL41 Cashier 2',
      'cashier',
      true
    );
    const inactiveCashierId = await createAuthUserWithProfile(
      admin,
      emails.inactiveCashier,
      password,
      'GL41 Inactive Cashier',
      'cashier',
      false
    );
    const advisorId = await createAuthUserWithProfile(
      admin,
      emails.advisor,
      password,
      'GL41 Advisor',
      'advisor',
      true
    );
    created.userIds.push(cashier1Id, cashier2Id, inactiveCashierId, advisorId);

    const { data: program, error: progErr } = await admin
      .from('programs')
      .insert({ name: `GL41 Program ${stamp}` })
      .select('id')
      .single();
    if (progErr) throw progErr;
    created.programId = program.id;

    const { data: course, error: courseErr } = await admin
      .from('courses')
      .insert({
        program_id: program.id,
        code: `GL41-C-${stamp}`,
        name: 'GL41 Live Course',
        level: 'Intermediate',
        duration_weeks: 12,
        list_price: 6_000_000,
      })
      .select('id')
      .single();
    if (courseErr) throw courseErr;
    created.courseId = course.id;

    const { data: teacher, error: teacherErr } = await admin
      .from('teachers')
      .insert({ full_name: 'GL41 Teacher' })
      .select('id')
      .single();
    if (teacherErr) throw teacherErr;
    created.teacherId = teacher.id;

    const { data: cls, error: classErr } = await admin
      .from('classes')
      .insert({
        code: `GL41-L-${stamp}`,
        course_id: course.id,
        teacher_id: teacher.id,
        start_date: '2027-02-01',
        max_students: 10,
        status: 'enrolling',
        created_by: advisorId,
      })
      .select('id')
      .single();
    if (classErr) throw classErr;
    created.classId = cls.id;

    const { data: student, error: stuErr } = await admin
      .from('students')
      .insert({
        student_code: `GL41-HV-${stamp}`,
        full_name: 'GL41 Student',
        date_of_birth: '2002-05-10',
        phone: '0909888777',
        created_by: advisorId,
      })
      .select('id')
      .single();
    if (stuErr) throw stuErr;
    created.studentId = student.id;

    // Tạo đăng ký 5.400.000đ (6.000.000 giảm 10%)
    const { data: enrollment, error: enrErr } = await admin
      .from('enrollments')
      .insert({
        student_id: student.id,
        class_id: cls.id,
        applied_fee: 6_000_000,
        discount_percent: 10,
        amount_due: 5_400_000,
        created_by: advisorId,
      })
      .select('id')
      .single();
    if (enrErr) throw enrErr;
    created.enrollmentId = enrollment.id;

    const signIn = async (email) => {
      const client = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const res = await client.auth.signInWithPassword({ email, password });
      if (res.error) throw res.error;
      return client;
    };

    const cashier1Client = await signIn(emails.cashier1);
    const cashier2Client = await signIn(emails.cashier2);
    const inactiveClient = await signIn(emails.inactiveCashier);
    const advisorClient = await signIn(emails.advisor);

    // PM05 / AU08: Tư vấn và thu ngân bị khóa bị từ chối ở RPC & RLS
    const advisorRpc = await advisorClient.rpc('create_payment', {
      p_enrollment_id: enrollment.id,
      p_amount: 500_000,
      p_method: 'cash',
      p_note: null,
    });
    assert.ok(advisorRpc.error, 'AU08: Tư vấn không được gọi create_payment');

    const inactiveRpc = await inactiveClient.rpc('create_payment', {
      p_enrollment_id: enrollment.id,
      p_amount: 500_000,
      p_method: 'cash',
      p_note: null,
    });
    assert.ok(inactiveRpc.error, 'Tài khoản bị khóa không được gọi create_payment');

    // TC17: Từ chối 0, âm, vượt nợ
    await assert.rejects(
      () =>
        createPaymentWithChecks(cashier1Client, {
          enrollmentId: enrollment.id,
          amount: 0,
          method: 'cash',
          note: null,
        }),
      (err) => err instanceof PaymentServiceError && err.code === 'INVALID_AMOUNT'
    );

    await assert.rejects(
      () =>
        createPaymentWithChecks(cashier1Client, {
          enrollmentId: enrollment.id,
          amount: 5_500_000,
          method: 'cash',
          note: null,
        }),
      (err) =>
        err instanceof PaymentServiceError &&
        err.code === 'AMOUNT_EXCEEDS_BALANCE' &&
        err.currentBalance === 5_400_000
    );

    // TC16: Thu đợt 1 = 2.000.000 -> còn nợ 3.400.000
    const p1 = await createPaymentWithChecks(cashier1Client, {
      enrollmentId: enrollment.id,
      amount: 2_000_000,
      method: 'cash',
      note: 'Thu đợt 1 live',
    });
    assert.equal(p1.balance, 3_400_000);

    // PM06 / BR12: Trigger chặn UPDATE và DELETE trên bảng payments
    const { error: updateErr } = await admin
      .from('payments')
      .update({ amount: 1_000_000 })
      .eq('id', p1.id);
    assert.ok(updateErr, 'BR12: Không cho phép sửa phiếu thu đã lập');

    const { error: deleteErr } = await admin
      .from('payments')
      .delete()
      .eq('id', p1.id);
    assert.ok(deleteErr, 'BR12: Không cho phép xóa phiếu thu đã lập');

    // PM04 / PM07 / UC08 E3: Hai lệnh đồng thời thu 2.500.000 khi chỉ còn 3.400.000
    const raceResults = await Promise.allSettled([
      createPaymentWithChecks(cashier1Client, {
        enrollmentId: enrollment.id,
        amount: 2_500_000,
        method: 'cash',
        note: 'Race 1',
      }),
      createPaymentWithChecks(cashier2Client, {
        enrollmentId: enrollment.id,
        amount: 2_500_000,
        method: 'bank_transfer',
        note: 'Race 2',
      }),
    ]);

    const okCount = raceResults.filter((r) => r.status === 'fulfilled').length;
    const failCount = raceResults.filter((r) => r.status === 'rejected').length;
    assert.equal(okCount, 1);
    assert.equal(failCount, 1);

    // Thu nốt phần còn lại 900.000 để tất toán về 0
    const pFinal = await createPaymentWithChecks(cashier1Client, {
      enrollmentId: enrollment.id,
      amount: 900_000,
      method: 'bank_transfer',
      note: 'Tất toán',
    });
    assert.equal(pFinal.balance, 0);

    // UC08 A3: Đã thu đủ (balance = 0) -> từ chối thu thêm
    await assert.rejects(
      () =>
        createPaymentWithChecks(cashier1Client, {
          enrollmentId: enrollment.id,
          amount: 100_000,
          method: 'cash',
          note: null,
        }),
      (err) =>
        err instanceof PaymentServiceError &&
        err.code === 'AMOUNT_EXCEEDS_BALANCE' &&
        err.currentBalance === 0
    );

    const listRes = await listPaymentsWithDetails(cashier1Client, {
      page: 1,
      pageSize: 10,
      enrollmentId: enrollment.id,
    });
    assert.equal(listRes.items.length, 3);
    assert.equal(listRes.summary.total_amount, 5_400_000);

    const firstDetail = await getPaymentById(cashier1Client, p1.id);
    assert.equal(firstDetail.balance_after_payment, 3_400_000);

    console.log('[GL-41 Live] Toàn bộ kiểm thử live create_payment, đồng thời & BR12 ĐẠT.');
  } finally {
    // Lưu ý: bảng payments có trigger prevent_payment_mutation (BR12) chặn cả DELETE từ service_role,
    // nên dọn dẹp dữ liệu thử nghiệm theo best-effort và không ném lỗi nếu trigger chặn xóa bản ghi phụ thuộc.
    try {
      if (created.enrollmentId) {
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
      if (created.userIds.length > 0) {
        await admin.from('profiles').delete().in('id', created.userIds);
        for (const uid of created.userIds) {
          await admin.auth.admin.deleteUser(uid);
        }
      }
    } catch {
      // Bỏ qua lỗi dọn dẹp do trigger bất biến của payments
    }
  }
}

main().catch((err) => {
  console.error('[GL-41 Live] Lỗi:', err);
  process.exitCode = 1;
});
