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

async function createAuthUserWithProfile(admin, email, password, fullName, role, isActive) {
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
      '[GL-39 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY (cấu hình trong môi trường hoặc .env.local).'
    );
    return;
  }

  const {
    createEnrollmentWithChecks,
    EnrollmentServiceError,
    listEnrollments,
  } = await import('@/services/enrollments.service');

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const password = `Gl39!Pass${stamp}`;
  const emails = {
    advisor: `gl39-advisor-${stamp}@example.com`,
    advisor2: `gl39-advisor2-${stamp}@example.com`,
    inactiveAdvisor: `gl39-inactive-${stamp}@example.com`,
    cashier: `gl39-cashier-${stamp}@example.com`,
  };

  const createdIds = {
    userIds: [],
    programId: null,
    courseId: null,
    teacherId: null,
    classIds: [],
    studentIds: [],
  };

  try {
    const advisorId = await createAuthUserWithProfile(
      admin,
      emails.advisor,
      password,
      'GL39 Advisor 1',
      'advisor',
      true
    );
    createdIds.userIds.push(advisorId);

    const advisor2Id = await createAuthUserWithProfile(
      admin,
      emails.advisor2,
      password,
      'GL39 Advisor 2',
      'advisor',
      true
    );
    createdIds.userIds.push(advisor2Id);

    const inactiveAdvisorId = await createAuthUserWithProfile(
      admin,
      emails.inactiveAdvisor,
      password,
      'GL39 Inactive Advisor',
      'advisor',
      false
    );
    createdIds.userIds.push(inactiveAdvisorId);

    const cashierId = await createAuthUserWithProfile(
      admin,
      emails.cashier,
      password,
      'GL39 Cashier',
      'cashier',
      true
    );
    createdIds.userIds.push(cashierId);

    const { data: program, error: progErr } = await admin
      .from('programs')
      .insert({ name: `GL39 Program ${stamp}` })
      .select('id')
      .single();
    if (progErr) throw progErr;
    createdIds.programId = program.id;

    const { data: course, error: courseErr } = await admin
      .from('courses')
      .insert({
        program_id: program.id,
        code: `GL39-C-${stamp}`,
        name: 'GL39 Live Course',
        level: 'Intermediate',
        duration_weeks: 8,
        list_price: 6_000_000,
      })
      .select('id')
      .single();
    if (courseErr) throw courseErr;
    createdIds.courseId = course.id;

    const { data: teacher, error: teacherErr } = await admin
      .from('teachers')
      .insert({ full_name: 'GL39 Teacher' })
      .select('id')
      .single();
    if (teacherErr) throw teacherErr;
    createdIds.teacherId = teacher.id;

    // Tạo đủ các lớp cho TC08–TC15: enrolling (max 2), preparing, in_progress, completed, cancelled, single-seat (max 1)
    const classSpecs = [
      { key: 'enrolling', status: 'enrolling', max_students: 2, teacher_id: teacher.id },
      { key: 'preparing', status: 'preparing', max_students: 10, teacher_id: teacher.id },
      { key: 'in_progress', status: 'in_progress', max_students: 10, teacher_id: teacher.id },
      { key: 'completed', status: 'completed', max_students: 10, teacher_id: teacher.id },
      { key: 'cancelled', status: 'cancelled', max_students: 10, teacher_id: null },
      { key: 'singleSeat', status: 'enrolling', max_students: 1, teacher_id: teacher.id },
    ];

    const classByKey = {};
    for (const spec of classSpecs) {
      const { data: cls, error: classErr } = await admin
        .from('classes')
        .insert({
          code: `GL39-${spec.key}-${stamp}`,
          course_id: course.id,
          teacher_id: spec.teacher_id,
          start_date: '2027-02-01',
          max_students: spec.max_students,
          status: spec.status,
          created_by: advisorId,
        })
        .select('id')
        .single();
      if (classErr) throw classErr;
      createdIds.classIds.push(cls.id);
      classByKey[spec.key] = cls.id;
    }

    const { data: students, error: stuErr } = await admin
      .from('students')
      .insert([
        {
          student_code: `GL39-A1-${stamp}`,
          full_name: 'GL39 Adult 1',
          date_of_birth: '2000-01-01',
          created_by: advisorId,
        },
        {
          student_code: `GL39-A2-${stamp}`,
          full_name: 'GL39 Adult 2',
          date_of_birth: '2000-02-02',
          created_by: advisorId,
        },
        {
          student_code: `GL39-A3-${stamp}`,
          full_name: 'GL39 Adult 3',
          date_of_birth: '2001-03-03',
          created_by: advisorId,
        },
        {
          student_code: `GL39-M1-${stamp}`,
          full_name: 'GL39 Minor 1',
          date_of_birth: '2012-06-15',
          created_by: advisorId,
        },
      ])
      .select('id, student_code');
    if (stuErr || !students || students.length !== 4) {
      throw stuErr ?? new Error('Không tạo được 4 học viên test');
    }
    createdIds.studentIds = students.map((s) => s.id);
    const [adult1, adult2, adult3, minor1] = createdIds.studentIds;

    // Tạo 1 người giám hộ nhưng is_active = false cho minor1 để kiểm tra BR08
    const { error: guardErr } = await admin.from('guardians').insert({
      student_id: minor1,
      full_name: 'Inactive Guardian',
      relationship: 'Cha',
      phone: '0909111222',
      is_active: false,
    });
    if (guardErr) throw guardErr;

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
    const advisorClient1 = await signIn(emails.advisor);
    const advisorClient2 = await signIn(emails.advisor2);
    const inactiveAdvisorClient = await signIn(emails.inactiveAdvisor);
    const cashierClient = await signIn(emails.cashier);

    // 1. TC08 (BR05): lớp không ở trạng thái Đang tuyển sinh
    for (const badStatus of ['preparing', 'in_progress', 'completed', 'cancelled']) {
      const { error } = await advisorClient1.rpc('create_enrollment', {
        p_student_id: adult1,
        p_class_id: classByKey[badStatus],
        p_discount_percent: 0,
      });
      assert.equal(error?.message, 'CLASS_NOT_ENROLLING', `TC08 thất bại ở trạng thái ${badStatus}`);
    }

    // 2. TC09 + Service-layer live check: đăng ký thành công & tính đúng công thức 2.5.2
    const enrolled1 = await createEnrollmentWithChecks(advisorClient1, {
      studentId: adult1,
      classId: classByKey.enrolling,
      discountPercent: 10,
    });
    assert.equal(enrolled1.applied_fee, 6_000_000);
    assert.equal(enrolled1.discount_percent, 10);
    assert.equal(enrolled1.amount_due, 5_400_000);
    assert.equal(enrolled1.created_by, advisorId);

    // 3. TC10 (BR07): đăng ký trùng lớp
    await assert.rejects(
      () =>
        createEnrollmentWithChecks(advisorClient1, {
          studentId: adult1,
          classId: classByKey.enrolling,
          discountPercent: 0,
        }),
      (err) => err instanceof EnrollmentServiceError && err.code === 'DUPLICATE_ENROLLMENT'
    );

    // 4. TC13 (BR08): học viên dưới 18 tuổi chưa có người giám hộ active -> GUARDIAN_REQUIRED, thêm active -> thành công
    const minorBefore = await advisorClient1.rpc('create_enrollment', {
      p_student_id: minor1,
      p_class_id: classByKey.enrolling,
      p_discount_percent: 0,
    });
    assert.equal(minorBefore.error?.message, 'GUARDIAN_REQUIRED');

    const { error: activeGuardErr } = await admin.from('guardians').insert({
      student_id: minor1,
      full_name: 'Active Guardian',
      relationship: 'Mẹ',
      phone: '0909333444',
      is_active: true,
    });
    if (activeGuardErr) throw activeGuardErr;

    const minorEnrolled = await createEnrollmentWithChecks(advisorClient1, {
      studentId: minor1,
      classId: classByKey.enrolling,
      discountPercent: 0,
    });
    assert.equal(minorEnrolled.amount_due, 6_000_000);

    // 5. TC11 (BR06): lớp max_students = 2 đã đủ 2 người -> CLASS_FULL
    await assert.rejects(
      () =>
        createEnrollmentWithChecks(advisorClient1, {
          studentId: adult2,
          classId: classByKey.enrolling,
          discountPercent: 0,
        }),
      (err) => err instanceof EnrollmentServiceError && err.code === 'CLASS_FULL'
    );

    // 6. TC12 (S09.4 Concurrency): 2 yêu cầu đồng thời tranh chỗ cuối của lớp singleSeat (max_students = 1)
    const [resA, resB] = await Promise.all([
      advisorClient1.rpc('create_enrollment', {
        p_student_id: adult2,
        p_class_id: classByKey.singleSeat,
        p_discount_percent: 10,
      }),
      advisorClient2.rpc('create_enrollment', {
        p_student_id: adult3,
        p_class_id: classByKey.singleSeat,
        p_discount_percent: 10,
      }),
    ]);

    const successes = [resA, resB].filter((r) => !r.error);
    const failures = [resA, resB].filter((r) => r.error);
    assert.equal(successes.length, 1, 'TC12 phải có đúng 1 yêu cầu thành công');
    assert.equal(failures.length, 1, 'TC12 phải có đúng 1 yêu cầu bị từ chối');
    assert.equal(failures[0].error?.message, 'CLASS_FULL');
    assert.equal(Number(successes[0].data.amount_due), 5_400_000);

    const { count: singleSeatCount } = await admin
      .from('enrollments')
      .select('id', { count: 'exact', head: true })
      .eq('class_id', classByKey.singleSeat);
    assert.equal(singleSeatCount, 1);

    // 7. TC14 (BR09): đổi học phí khóa học không làm đổi đăng ký cũ
    const { error: priceErr } = await admin
      .from('courses')
      .update({ list_price: 7_500_000 })
      .eq('id', course.id);
    if (priceErr) throw priceErr;

    const { data: persisted } = await admin
      .from('enrollments')
      .select('applied_fee, amount_due')
      .eq('id', enrolled1.id)
      .single();
    assert.equal(Number(persisted.applied_fee), 6_000_000);
    assert.equal(Number(persisted.amount_due), 5_400_000);

    // 8. TC15 & AU07: mức giảm ngoài 0-50, sai vai trò, tài khoản bị khóa, chưa đăng nhập, ghi trực tiếp bảng
    for (const badDiscount of [-1, 51]) {
      const { error } = await advisorClient1.rpc('create_enrollment', {
        p_student_id: adult3,
        p_class_id: classByKey.enrolling,
        p_discount_percent: badDiscount,
      });
      assert.equal(error?.message, 'INVALID_DISCOUNT');
    }

    const cashierRpc = await cashierClient.rpc('create_enrollment', {
      p_student_id: adult3,
      p_class_id: classByKey.enrolling,
      p_discount_percent: 0,
    });
    assert.equal(cashierRpc.error?.message, 'FORBIDDEN');

    const inactiveRpc = await inactiveAdvisorClient.rpc('create_enrollment', {
      p_student_id: adult3,
      p_class_id: classByKey.enrolling,
      p_discount_percent: 0,
    });
    assert.equal(inactiveRpc.error?.message, 'FORBIDDEN');

    const anonRpc = await anonClient.rpc('create_enrollment', {
      p_student_id: adult3,
      p_class_id: classByKey.enrolling,
      p_discount_percent: 0,
    });
    assert.ok(anonRpc.error, 'Anon không được phép gọi create_enrollment');

    const directInsert = await advisorClient1.from('enrollments').insert({
      student_id: adult3,
      class_id: classByKey.enrolling,
      applied_fee: 6_000_000,
      discount_percent: 0,
      amount_due: 6_000_000,
      created_by: advisorId,
    });
    assert.ok(directInsert.error, 'Không được phép INSERT trực tiếp vào bảng enrollments');

    // 9. Service-layer listEnrollments live check
    const listed = await listEnrollments(advisorClient1, {
      page: 1,
      pageSize: 10,
      classId: classByKey.enrolling,
    });
    assert.equal(listed.items.length, 2);
    assert.equal(listed.pagination.total, 2);

    console.log('[GL-39 Live] Tất cả ca kiểm thử TC08–TC15, AU07, TC12 đồng thời và service layer đều ĐẠT trên Supabase local.');
  } finally {
    if (createdIds.classIds.length > 0) {
      await admin.from('enrollments').delete().in('class_id', createdIds.classIds);
      await admin.from('classes').delete().in('id', createdIds.classIds);
    }
    if (createdIds.studentIds.length > 0) {
      await admin.from('guardians').delete().in('student_id', createdIds.studentIds);
      await admin.from('students').delete().in('id', createdIds.studentIds);
    }
    if (createdIds.teacherId) {
      await admin.from('teachers').delete().eq('id', createdIds.teacherId);
    }
    if (createdIds.courseId) {
      await admin.from('courses').delete().eq('id', createdIds.courseId);
    }
    if (createdIds.programId) {
      await admin.from('programs').delete().eq('id', createdIds.programId);
    }
    if (createdIds.userIds.length > 0) {
      await admin.from('profiles').delete().in('id', createdIds.userIds);
      for (const uid of createdIds.userIds) {
        await admin.auth.admin.deleteUser(uid);
      }
    }
  }
}

main().catch((err) => {
  console.error('[GL-39 Live] Lỗi:', err);
  process.exitCode = 1;
});
