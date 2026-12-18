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
  role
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
    is_active: true,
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
    throw error;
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
      '[GL-40 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const {
    createEnrollmentWithChecks,
    EnrollmentServiceError,
    getEnrollmentById,
    listEnrollmentsWithDetails,
  } = await import('../src/services/enrollments.service.ts');

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const password = `Gl40!Pass${stamp}`;
  const emails = {
    advisor: `gl40-advisor-${stamp}@example.com`,
    academic: `gl40-academic-${stamp}@example.com`,
    cashier: `gl40-cashier-${stamp}@example.com`,
    admin: `gl40-admin-${stamp}@example.com`,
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
  };

  try {
    const [advisorId, academicId, cashierId, adminId] = await Promise.all([
      createAuthUserWithProfile(admin, emails.advisor, password, 'GL40 Advisor', 'advisor'),
      createAuthUserWithProfile(admin, emails.academic, password, 'GL40 Academic', 'academic'),
      createAuthUserWithProfile(admin, emails.cashier, password, 'GL40 Cashier', 'cashier'),
      createAuthUserWithProfile(admin, emails.admin, password, 'GL40 Admin', 'admin'),
    ]);
    created.userIds.push(advisorId, academicId, cashierId, adminId);

    const { data: program, error: progErr } = await admin
      .from('programs')
      .insert({ name: `GL40 Program ${stamp}`, is_active: true })
      .select('id')
      .single();
    if (progErr) throw progErr;
    created.programId = program.id;

    const { data: course, error: courseErr } = await admin
      .from('courses')
      .insert({
        program_id: program.id,
        code: `GL40-C-${stamp}`,
        name: 'GL40 Test Course',
        level: 'Beginner',
        duration_weeks: 10,
        list_price: 4_000_000,
        is_active: true,
      })
      .select('id')
      .single();
    if (courseErr) throw courseErr;
    created.courseId = course.id;

    const { data: teacher, error: teacherErr } = await admin
      .from('teachers')
      .insert({ full_name: `GL40 Teacher ${stamp}`, is_active: true })
      .select('id')
      .single();
    if (teacherErr) throw teacherErr;
    created.teacherId = teacher.id;

    const { data: cls, error: classErr } = await admin
      .from('classes')
      .insert({
        code: `GL40-L-${stamp}`,
        course_id: course.id,
        teacher_id: teacher.id,
        start_date: '2027-03-01',
        max_students: 10,
        schedule_text: 'T2, T4 18:00',
        status: 'enrolling',
        created_by: academicId,
      })
      .select('id')
      .single();
    if (classErr) throw classErr;
    created.classId = cls.id;

    const { data: student, error: studentErr } = await admin
      .from('students')
      .insert({
        student_code: `GL40-HV-${stamp}`,
        full_name: 'Học Viên GL40',
        date_of_birth: '2014-05-10',
        phone: '0909123456',
        created_by: advisorId,
      })
      .select('id')
      .single();
    if (studentErr) throw studentErr;
    created.studentId = student.id;

    const { data: guardian, error: guardianErr } = await admin
      .from('guardians')
      .insert({
        student_id: student.id,
        full_name: 'Phụ Huynh GL40',
        relationship: 'Mẹ',
        phone: '0909000111',
        is_active: true,
      })
      .select('id')
      .single();
    if (guardianErr) throw guardianErr;
    created.guardianId = guardian.id;

    const [advisorClient, academicClient, cashierClient, adminClient] =
      await Promise.all([
        signInAs(supabaseUrl, anonKey, emails.advisor, password),
        signInAs(supabaseUrl, anonKey, emails.academic, password),
        signInAs(supabaseUrl, anonKey, emails.cashier, password),
        signInAs(supabaseUrl, anonKey, emails.admin, password),
      ]);

    const enrollment = await createEnrollmentWithChecks(advisorClient, {
      studentId: student.id,
      classId: cls.id,
      discountPercent: 10,
    });
    created.enrollmentId = enrollment.id;
    assert.equal(enrollment.amount_due, 3_600_000);

    // Tư vấn đọc danh sách & chi tiết đầy đủ
    const advisorList = await listEnrollmentsWithDetails(advisorClient, {
      page: 1,
      pageSize: 10,
      search: `GL40-HV-${stamp}`,
    });
    assert.equal(advisorList.items.length, 1);
    assert.equal(advisorList.items[0].balance, 3_600_000);

    const advisorDetail = await getEnrollmentById(advisorClient, enrollment.id);
    assert.equal(advisorDetail.active_guardians?.length, 1);
    assert.equal(advisorDetail.program_name, `GL40 Program ${stamp}`);

    // Học vụ đọc danh sách & chi tiết (không có balance)
    const academicDetail = await getEnrollmentById(academicClient, enrollment.id);
    assert.equal(academicDetail.balance, null);
    assert.equal(academicDetail.active_guardians?.length, 1);

    // Thu ngân đọc danh sách & chi tiết giới hạn (NFR03)
    const cashierList = await listEnrollmentsWithDetails(cashierClient, {
      page: 1,
      pageSize: 10,
      search: `GL40-HV-${stamp}`,
    });
    assert.equal(cashierList.items.length, 1);
    assert.equal(cashierList.items[0].student_phone, '0909123456');
    assert.equal(cashierList.items[0].student_date_of_birth, null);

    const cashierDetail = await getEnrollmentById(cashierClient, enrollment.id);
    assert.equal(cashierDetail.active_guardians, null);
    assert.equal(cashierDetail.balance, 3_600_000);

    // Admin bị chặn
    await assert.rejects(
      () => getEnrollmentById(adminClient, enrollment.id),
      (err) => err instanceof EnrollmentServiceError && err.code === 'FORBIDDEN'
    );

    console.log('[GL-40 Live] Kiểm thử service & RLS cho 4 vai trò ĐẠT.');
  } finally {
    if (created.enrollmentId) {
      await admin.from('enrollments').delete().eq('id', created.enrollmentId);
    }
    if (created.guardianId) {
      await admin.from('guardians').delete().eq('id', created.guardianId);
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
      await admin.auth.admin.deleteUser(userId);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
