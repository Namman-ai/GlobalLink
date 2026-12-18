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
      '[GL-38 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const {
    createGuardian,
    getGuardianById,
    listGuardiansByStudent,
    updateGuardian,
  } = await import('../src/services/guardians.service.ts');

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const password = `Gl38!Pass${stamp}`;
  const emails = {
    advisor: `gl38-advisor-${stamp}@example.com`,
    academic: `gl38-academic-${stamp}@example.com`,
    cashier: `gl38-cashier-${stamp}@example.com`,
    admin: `gl38-admin-${stamp}@example.com`,
  };

  const created = {
    userIds: [],
    programId: null,
    courseId: null,
    teacherId: null,
    classId: null,
    studentId: null,
    guardianIds: [],
    enrollmentId: null,
  };

  try {
    const advisorId = await createAuthUserWithProfile(
      admin,
      emails.advisor,
      password,
      'GL38 Advisor',
      'advisor'
    );
    const academicId = await createAuthUserWithProfile(
      admin,
      emails.academic,
      password,
      'GL38 Academic',
      'academic'
    );
    const cashierId = await createAuthUserWithProfile(
      admin,
      emails.cashier,
      password,
      'GL38 Cashier',
      'cashier'
    );
    const adminId = await createAuthUserWithProfile(
      admin,
      emails.admin,
      password,
      'GL38 Admin',
      'admin'
    );
    created.userIds.push(advisorId, academicId, cashierId, adminId);

    const advisorClient = await signInAs(
      supabaseUrl,
      anonKey,
      emails.advisor,
      password
    );
    const academicClient = await signInAs(
      supabaseUrl,
      anonKey,
      emails.academic,
      password
    );
    const cashierClient = await signInAs(
      supabaseUrl,
      anonKey,
      emails.cashier,
      password
    );
    const adminClient = await signInAs(
      supabaseUrl,
      anonKey,
      emails.admin,
      password
    );

    // Chuẩn bị học viên dưới 18 tuổi + lớp đang tuyển sinh
    const { data: student, error: studentErr } = await admin
      .from('students')
      .insert({
        student_code: `HV-GL38-${stamp}`,
        full_name: `Học viên GL38 ${stamp}`,
        date_of_birth: '2014-06-22',
        phone: '0909888777',
        created_by: advisorId,
      })
      .select('id')
      .single();
    if (studentErr) throw studentErr;
    created.studentId = student.id;

    // 1. Tư vấn thêm 2 người giám hộ
    const g1 = await createGuardian(advisorClient, student.id, {
      fullName: 'Nguyễn Thu Hà',
      relationship: 'Mẹ',
      phone: '0988111001',
      email: `ha-${stamp}@example.com`,
      isActive: true,
    });
    created.guardianIds.push(g1.id);

    const g2 = await createGuardian(advisorClient, student.id, {
      fullName: 'Trần Văn Hùng',
      relationship: 'Cha',
      phone: '0988111002',
      email: null,
      isActive: true,
    });
    created.guardianIds.push(g2.id);

    // 2. AU09: Học vụ đọc được danh sách & chi tiết người giám hộ
    const academicList = await listGuardiansByStudent(
      academicClient,
      'academic',
      student.id
    );
    assert.equal(academicList.total_count, 2);
    assert.equal(academicList.active_count, 2);

    const academicDetail = await getGuardianById(
      academicClient,
      'academic',
      g1.id
    );
    assert.equal(academicDetail.full_name, 'Nguyễn Thu Hà');

    // 3. AU10: Học vụ bị chặn tạo / sửa người giám hộ ở RLS
    await assert.rejects(
      () =>
        createGuardian(academicClient, student.id, {
          fullName: 'Blocked Academic',
          relationship: 'Cô',
          phone: '0988111003',
          email: null,
          isActive: true,
        }),
      (err) => err?.code === 'FORBIDDEN'
    );
    await assert.rejects(
      () =>
        updateGuardian(academicClient, g1.id, {
          phone: '0988999000',
        }),
      (err) => err?.code === 'FORBIDDEN'
    );

    // 4. Thu ngân và Admin bị chặn đọc/ghi guardians
    await assert.rejects(
      () => listGuardiansByStudent(cashierClient, 'cashier', student.id),
      (err) => err?.code === 'FORBIDDEN'
    );
    await assert.rejects(
      () => listGuardiansByStudent(adminClient, 'admin', student.id),
      (err) => err?.code === 'FORBIDDEN'
    );
    const cashierRaw = await cashierClient
      .from('guardians')
      .select('id')
      .eq('student_id', student.id);
    assert.equal((cashierRaw.data ?? []).length, 0);
    const adminRaw = await adminClient
      .from('guardians')
      .select('id')
      .eq('student_id', student.id);
    assert.equal((adminRaw.data ?? []).length, 0);

    // 5. Tạo đăng ký cho học viên dưới 18 tuổi và kiểm chứng BR08 LAST_GUARDIAN_REQUIRED
    const { data: program, error: progErr } = await admin
      .from('programs')
      .insert({ name: `Prog GL38 ${stamp}`, is_active: true })
      .select('id')
      .single();
    if (progErr) throw progErr;
    created.programId = program.id;

    const { data: course, error: courseErr } = await admin
      .from('courses')
      .insert({
        program_id: program.id,
        code: `CRS-GL38-${stamp}`,
        name: `Course GL38 ${stamp}`,
        level: 'Kids',
        duration_weeks: 8,
        list_price: 3_000_000,
        is_active: true,
      })
      .select('id')
      .single();
    if (courseErr) throw courseErr;
    created.courseId = course.id;

    const { data: teacher, error: teacherErr } = await admin
      .from('teachers')
      .insert({ full_name: `Teacher GL38 ${stamp}`, is_active: true })
      .select('id')
      .single();
    if (teacherErr) throw teacherErr;
    created.teacherId = teacher.id;

    const { data: cls, error: classErr } = await admin
      .from('classes')
      .insert({
        code: `CLS-GL38-${stamp}`,
        course_id: course.id,
        teacher_id: teacher.id,
        start_date: '2026-12-25',
        max_students: 10,
        status: 'enrolling',
      })
      .select('id')
      .single();
    if (classErr) throw classErr;
    created.classId = cls.id;

    const { data: enrollment, error: enrErr } = await admin
      .from('enrollments')
      .insert({
        student_id: student.id,
        class_id: cls.id,
        applied_fee: 3_000_000,
        discount_percent: 0,
        amount_due: 3_000_000,
        created_by: advisorId,
      })
      .select('id')
      .single();
    if (enrErr) throw enrErr;
    created.enrollmentId = enrollment.id;

    // Ngừng liên hệ g2 khi vẫn còn g1 active -> thành công
    const deactivatedG2 = await updateGuardian(advisorClient, g2.id, {
      isActive: false,
    });
    assert.equal(deactivatedG2.is_active, false);

    // Ngừng liên hệ g1 (người giám hộ active cuối cùng) -> bị chặn ở service & trigger DB
    await assert.rejects(
      () => updateGuardian(advisorClient, g1.id, { isActive: false }),
      (err) => err?.code === 'LAST_GUARDIAN_REQUIRED'
    );

    const { error: directTriggerErr } = await advisorClient
      .from('guardians')
      .update({ is_active: false })
      .eq('id', g1.id);
    assert.ok(directTriggerErr);
    assert.ok(
      directTriggerErr.message?.includes('LAST_GUARDIAN_REQUIRED') ||
        directTriggerErr.code === 'P0001'
    );

    // Sửa thông tin g1 vẫn thành công
    const updatedG1 = await updateGuardian(advisorClient, g1.id, {
      phone: '0988111999',
    });
    assert.equal(updatedG1.phone, '0988111999');

    console.log(
      '[GL-38 Live] Tất cả kịch bản người giám hộ, RLS (AU09/AU10) và trigger BR08 đạt 100%.'
    );
  } finally {
    if (created.enrollmentId) {
      await admin.from('enrollments').delete().eq('id', created.enrollmentId);
    }
    if (created.guardianIds.length > 0) {
      await admin.from('guardians').delete().in('id', created.guardianIds);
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
      for (const userId of created.userIds) {
        await admin.auth.admin.deleteUser(userId);
      }
    }
  }
}

main().catch((error) => {
  console.error('[GL-38 Live] Lỗi kiểm thử:', error);
  process.exitCode = 1;
});
