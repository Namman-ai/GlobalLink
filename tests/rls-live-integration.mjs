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
      '[GL-30 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const password = `Gl30!Pass${stamp}`;
  const emails = {
    admin: `gl30-admin-${stamp}@example.com`,
    academic: `gl30-academic-${stamp}@example.com`,
    advisor: `gl30-advisor-${stamp}@example.com`,
    cashier: `gl30-cashier-${stamp}@example.com`,
    inactive: `gl30-inactive-${stamp}@example.com`,
  };

  const created = {
    userIds: [],
    programId: null,
    courseId: null,
    teacherId: null,
    classId: null,
    studentId: null,
    guardianId: null,
    enrollmentId: null,
    paymentId: null,
    consultId: null,
  };

  try {
    const adminId = await createAuthUserWithProfile(admin, emails.admin, password, 'GL30 Admin', 'admin', true);
    const academicId = await createAuthUserWithProfile(admin, emails.academic, password, 'GL30 Academic', 'academic', true);
    const advisorId = await createAuthUserWithProfile(admin, emails.advisor, password, 'GL30 Advisor', 'advisor', true);
    const cashierId = await createAuthUserWithProfile(admin, emails.cashier, password, 'GL30 Cashier', 'cashier', true);
    const inactiveId = await createAuthUserWithProfile(admin, emails.inactive, password, 'GL30 Inactive', 'advisor', false);
    created.userIds.push(adminId, academicId, advisorId, cashierId, inactiveId);

    const { data: prog } = await admin.from('programs').insert({ name: `GL30 Program ${stamp}` }).select('id').single();
    created.programId = prog.id;

    const { data: course } = await admin
      .from('courses')
      .insert({
        program_id: prog.id,
        code: `GL30-C-${stamp}`,
        name: 'GL30 Course',
        level: 'Intermediate',
        duration_weeks: 8,
        list_price: 5_000_000,
      })
      .select('id')
      .single();
    created.courseId = course.id;

    const { data: teacher } = await admin.from('teachers').insert({ full_name: 'GL30 Teacher' }).select('id').single();
    created.teacherId = teacher.id;

    const { data: cls } = await admin
      .from('classes')
      .insert({
        code: `GL30-L-${stamp}`,
        course_id: course.id,
        teacher_id: teacher.id,
        start_date: '2027-02-01',
        max_students: 10,
        status: 'enrolling',
        created_by: academicId,
      })
      .select('id')
      .single();
    created.classId = cls.id;

    const { data: student } = await admin
      .from('students')
      .insert({
        student_code: `GL30-S-${stamp}`,
        full_name: 'GL30 Student',
        date_of_birth: '2003-01-01',
        phone: '0909123456',
        created_by: advisorId,
      })
      .select('id')
      .single();
    created.studentId = student.id;

    const { data: guardian } = await admin
      .from('guardians')
      .insert({
        student_id: student.id,
        full_name: 'GL30 Guardian',
        relationship: 'Mẹ',
        phone: '0909654321',
      })
      .select('id')
      .single();
    created.guardianId = guardian.id;

    const { data: enrollment } = await admin
      .from('enrollments')
      .insert({
        student_id: student.id,
        class_id: cls.id,
        applied_fee: 5_000_000,
        discount_percent: 0,
        amount_due: 5_000_000,
        created_by: advisorId,
      })
      .select('id')
      .single();
    created.enrollmentId = enrollment.id;

    const { data: payment } = await admin
      .from('payments')
      .insert({
        enrollment_id: enrollment.id,
        amount: 2_000_000,
        method: 'cash',
        created_by: cashierId,
      })
      .select('id')
      .single();
    created.paymentId = payment.id;

    const { data: consult } = await admin
      .from('consult_requests')
      .insert({
        full_name: 'GL30 Guest',
        contact: '0909000111',
        content: 'Cần tư vấn khóa học',
        consent: true,
        status: 'new',
      })
      .select('id')
      .single();
    created.consultId = consult.id;

    const signIn = async (email) => {
      const client = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const res = await client.auth.signInWithPassword({ email, password });
      if (res.error) throw res.error;
      return client;
    };

    const anonClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const adminClient = await signIn(emails.admin);
    const academicClient = await signIn(emails.academic);
    const advisorClient = await signIn(emails.advisor);
    const cashierClient = await signIn(emails.cashier);
    const inactiveClient = await signIn(emails.inactive);

    // AU03: Không thể tự đổi role trên profiles
    const selfPromote = await advisorClient.from('profiles').update({ role: 'admin' }).eq('id', advisorId);
    assert.ok(selfPromote.error, 'AU03: không được phép tự cập nhật role trên profiles');

    // Inactive user bị RLS chặn toàn bộ dữ liệu nghiệp vụ
    const inactiveStudents = await inactiveClient.from('students').select('id');
    assert.equal((inactiveStudents.data ?? []).length, 0);

    // AU04 & AU05: Tư vấn bị chặn payments nhưng đọc được enrollment_balances
    const advisorPayments = await advisorClient.from('payments').select('id');
    assert.equal((advisorPayments.data ?? []).length, 0);
    const advisorBalances = await advisorClient.from('enrollment_balances').select('*').eq('enrollment_id', enrollment.id);
    assert.equal(advisorBalances.data?.length, 1);
    assert.equal(Number(advisorBalances.data[0].balance), 3_000_000);

    // AU06: Admin đọc được consult_requests nhưng không UPDATE được
    const adminConsults = await adminClient.from('consult_requests').select('id').eq('id', consult.id);
    assert.equal(adminConsults.data?.length, 1);
    const adminPatchConsult = await adminClient.from('consult_requests').update({ status: 'processing' }).eq('id', consult.id).select('id');
    assert.equal((adminPatchConsult.data ?? []).length, 0);

    // AU09 & AU10: Học vụ đọc được guardians nhưng không INSERT được
    const academicGuardians = await academicClient.from('guardians').select('id').eq('id', guardian.id);
    assert.equal(academicGuardians.data?.length, 1);
    const academicInsertGuardian = await academicClient.from('guardians').insert({
      student_id: student.id,
      full_name: 'Blocked',
      relationship: 'Cha',
      phone: '0900000000',
    });
    assert.ok(academicInsertGuardian.error, 'AU10: Học vụ không được phép tạo guardian');

    // Thu ngân bị chặn students gốc nhưng đọc được cashier_students (chỉ 4 cột)
    const cashierRawStudents = await cashierClient.from('students').select('id');
    assert.equal((cashierRawStudents.data ?? []).length, 0);
    const cashierView = await cashierClient.from('cashier_students').select('*').eq('id', student.id);
    assert.equal(cashierView.data?.length, 1);
    assert.deepEqual(Object.keys(cashierView.data[0]).sort(), ['full_name', 'id', 'phone', 'student_code']);

    // Admin xem được class_seats nhưng không xem được enrollments gốc
    const adminEnrollments = await adminClient.from('enrollments').select('id');
    assert.equal((adminEnrollments.data ?? []).length, 0);
    const adminSeats = await adminClient.from('class_seats').select('*').eq('class_id', cls.id);
    assert.equal(adminSeats.data?.length, 1);
    assert.equal(adminSeats.data[0].enrolled_count, 1);

    // CB02: anon bị chặn truy cập các bảng & view nội bộ
    const anonStudents = await anonClient.from('students').select('id');
    assert.ok(anonStudents.error);
    const anonBalances = await anonClient.from('enrollment_balances').select('enrollment_id');
    assert.ok(anonBalances.error);

    console.log('[GL-30 Live] Toàn bộ kiểm thử RLS & 3 view nội bộ ĐẠT.');
  } finally {
    if (created.paymentId) await admin.from('payments').delete().eq('id', created.paymentId);
    if (created.enrollmentId) await admin.from('enrollments').delete().eq('id', created.enrollmentId);
    if (created.guardianId) await admin.from('guardians').delete().eq('id', created.guardianId);
    if (created.studentId) await admin.from('students').delete().eq('id', created.studentId);
    if (created.classId) await admin.from('classes').delete().eq('id', created.classId);
    if (created.teacherId) await admin.from('teachers').delete().eq('id', created.teacherId);
    if (created.courseId) await admin.from('courses').delete().eq('id', created.courseId);
    if (created.programId) await admin.from('programs').delete().eq('id', created.programId);
    if (created.consultId) await admin.from('consult_requests').delete().eq('id', created.consultId);
    if (created.userIds.length > 0) {
      await admin.from('profiles').delete().in('id', created.userIds);
      for (const uid of created.userIds) {
        await admin.auth.admin.deleteUser(uid);
      }
    }
  }
}

main().catch((err) => {
  console.error('[GL-30 Live] Lỗi:', err);
  process.exitCode = 1;
});
