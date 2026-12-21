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
      '[GL-36 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const {
    createClass,
    getClassById,
    listClasses,
    transitionClassStatus,
    updateClass,
  } = await import('../src/services/classes.service.ts');

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const password = `Gl36!Pass${stamp}`;
  const emails = {
    academic: `gl36-academic-${stamp}@example.com`,
    admin: `gl36-admin-${stamp}@example.com`,
    advisor: `gl36-advisor-${stamp}@example.com`,
    cashier: `gl36-cashier-${stamp}@example.com`,
  };

  const created = {
    userIds: [],
    programId: null,
    courseId: null,
    teacherId: null,
    studentId: null,
    enrollmentId: null,
    classIds: [],
  };

  try {
    created.userIds.push(
      await createAuthUserWithProfile(
        admin,
        emails.academic,
        password,
        'GL36 Academic',
        'academic'
      ),
      await createAuthUserWithProfile(
        admin,
        emails.admin,
        password,
        'GL36 Admin',
        'admin'
      ),
      await createAuthUserWithProfile(
        admin,
        emails.advisor,
        password,
        'GL36 Advisor',
        'advisor'
      ),
      await createAuthUserWithProfile(
        admin,
        emails.cashier,
        password,
        'GL36 Cashier',
        'cashier'
      )
    );

    const academicUserId = created.userIds[0];

    const { data: programRow, error: progErr } = await admin
      .from('programs')
      .insert({ name: `GL36 Program ${stamp}`, is_active: true })
      .select('id')
      .single();
    if (progErr || !programRow) throw progErr;
    created.programId = programRow.id;

    const { data: courseRow, error: courseErr } = await admin
      .from('courses')
      .insert({
        program_id: created.programId,
        code: `GL36-C-${stamp}`,
        name: `GL36 Course ${stamp}`,
        level: 'Intermediate',
        duration_weeks: 10,
        list_price: 5000000,
        is_active: true,
      })
      .select('id')
      .single();
    if (courseErr || !courseRow) throw courseErr;
    created.courseId = courseRow.id;

    const { data: teacherRow, error: teacherErr } = await admin
      .from('teachers')
      .insert({
        full_name: `GL36 Teacher ${stamp}`,
        expertise: 'IELTS',
        is_active: true,
      })
      .select('id')
      .single();
    if (teacherErr || !teacherRow) throw teacherErr;
    created.teacherId = teacherRow.id;

    const { data: studentRow, error: studentErr } = await admin
      .from('students')
      .insert({
        student_code: `GL36-HV-${stamp}`,
        full_name: 'GL36 Student',
        date_of_birth: '2000-01-01',
      })
      .select('id')
      .single();
    if (studentErr || !studentRow) throw studentErr;
    created.studentId = studentRow.id;

    const academicClient = await signInAs(
      supabaseUrl,
      anonKey,
      emails.academic,
      password
    );
    const adminClient = await signInAs(
      supabaseUrl,
      anonKey,
      emails.admin,
      password
    );
    const advisorClient = await signInAs(
      supabaseUrl,
      anonKey,
      emails.advisor,
      password
    );
    const cashierClient = await signInAs(
      supabaseUrl,
      anonKey,
      emails.cashier,
      password
    );

    // 1. Học vụ mở lớp mới ở trạng thái Chuẩn bị (chưa có giáo viên)
    const classCode = `GL36-L01-${stamp}`;
    const createdClass = await createClass(
      academicClient,
      {
        code: classCode,
        courseId: created.courseId,
        teacherId: null,
        startDate: '2027-03-01',
        maxStudents: 5,
        scheduleText: 'T2, T4 · 18:30',
      },
      academicUserId
    );
    created.classIds.push(createdClass.id);
    assert.equal(createdClass.status, 'preparing');
    assert.equal(createdClass.teacher_id, null);
    assert.equal(createdClass.enrolled_count, 0);
    assert.equal(createdClass.remaining_seats, 5);

    // 2. TC07 / BR04: Chuyển sang enrolling khi chưa có giáo viên -> TEACHER_REQUIRED
    await assert.rejects(
      () =>
        transitionClassStatus(academicClient, createdClass.id, {
          status: 'enrolling',
        }),
      (err) => err?.code === 'TEACHER_REQUIRED'
    );

    // 3. UC05 A2: Chuyển sai bảng 2.5.1 (preparing -> in_progress) -> INVALID_STATUS_TRANSITION
    await assert.rejects(
      () =>
        transitionClassStatus(academicClient, createdClass.id, {
          status: 'in_progress',
          teacherId: created.teacherId,
        }),
      (err) => err?.code === 'INVALID_STATUS_TRANSITION'
    );

    // 4. Gán giáo viên & mở tuyển sinh -> thành công
    await updateClass(academicClient, createdClass.id, {
      teacherId: created.teacherId,
    });
    const enrollingClass = await transitionClassStatus(
      academicClient,
      createdClass.id,
      { status: 'enrolling' }
    );
    assert.equal(enrollingClass.status, 'enrolling');
    assert.equal(enrollingClass.teacher_id, created.teacherId);

    // 5. Tạo 1 đăng ký vào lớp qua admin (mô phỏng ghi danh) để kiểm tra class_seats, BR06 floor và UC05 A3
    const { data: enrollmentRow, error: enrErr } = await admin
      .from('enrollments')
      .insert({
        student_id: created.studentId,
        class_id: createdClass.id,
        applied_fee: 5000000,
        discount_percent: 0,
        amount_due: 5000000,
        created_by: created.userIds[2],
      })
      .select('id')
      .single();
    if (enrErr || !enrollmentRow) throw enrErr;
    created.enrollmentId = enrollmentRow.id;

    // Kiểm tra view class_seats cập nhật đúng sĩ số
    const advisorList = await listClasses(advisorClient, {
      page: 1,
      pageSize: 10,
      search: classCode,
    });
    assert.equal(advisorList.items.length, 1);
    assert.equal(advisorList.items[0].enrolled_count, 1);
    assert.equal(advisorList.items[0].remaining_seats, 4);

    // Admin xem chi tiết qua class_seats mà không lỗi RLS enrollments
    const adminDetail = await getClassById(adminClient, createdClass.id, {
      includeEnrollments: false,
    });
    assert.equal(adminDetail.enrolled_count, 1);
    assert.equal(adminDetail.enrollments, null);

    // Không cho giảm max_students < enrolled_count
    await assert.rejects(
      () =>
        updateClass(academicClient, createdClass.id, {
          maxStudents: 0,
        }),
      (err) => err?.code === 'MAX_STUDENTS_BELOW_ENROLLED'
    );

    // Tạo thêm 1 đăng ký thứ 2 không được cần thiết; thử hạ max_students về 1 ok, tăng lên 3 rồi thử hạ với 2?
    // Ta kiểm tra trực tiếp trường hợp giảm về nhỏ hơn 1 đã chặn ở validation, và kiểm tra hủy lớp đang tuyển sinh đã có đăng ký (UC05 A3)
    await assert.rejects(
      () =>
        transitionClassStatus(academicClient, createdClass.id, {
          status: 'cancelled',
        }),
      (err) => err?.code === 'CLASS_HAS_ENROLLMENTS'
    );

    // 6. Chuyển vòng đời tiếp theo: enrolling -> in_progress -> completed
    const inProgressClass = await transitionClassStatus(
      academicClient,
      createdClass.id,
      { status: 'in_progress' }
    );
    assert.equal(inProgressClass.status, 'in_progress');

    const completedClass = await transitionClassStatus(
      academicClient,
      createdClass.id,
      { status: 'completed' }
    );
    assert.equal(completedClass.status, 'completed');
    assert.deepEqual(completedClass.allowed_next_statuses, []);

    // 7. Phân quyền RLS: Admin, Tư vấn, Thu ngân bị chặn ghi classes; Thu ngân đọc class_seats trả rỗng
    await assert.rejects(
      () =>
        createClass(
          adminClient,
          {
            code: `GL36-BLK-${stamp}`,
            courseId: created.courseId,
            teacherId: null,
            startDate: '2027-03-01',
            maxStudents: 10,
            scheduleText: null,
          },
          created.userIds[1]
        ),
      (err) => err?.code === 'FORBIDDEN'
    );

    await assert.rejects(
      () =>
        updateClass(advisorClient, createdClass.id, {
          scheduleText: 'Blocked update',
        }),
      (err) => err?.code === 'FORBIDDEN' || err?.code === 'NOT_FOUND'
    );

    const cashierList = await listClasses(cashierClient, {
      page: 1,
      pageSize: 10,
    });
    assert.equal(cashierList.items.length, 0);

    console.log(
      '[GL-36 Live] Tất cả kịch bản lớp học, class_seats, TC07/BR04 & RLS đạt 100%.'
    );
  } finally {
    if (created.enrollmentId) {
      await admin.from('enrollments').delete().eq('id', created.enrollmentId);
    }
    if (created.classIds.length > 0) {
      await admin.from('classes').delete().in('id', created.classIds);
    }
    if (created.studentId) {
      await admin.from('students').delete().eq('id', created.studentId);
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
  console.error('[GL-36 Live] Lỗi kiểm thử:', error);
  process.exitCode = 1;
});
