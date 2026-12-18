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
      '[GL-34 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const {
    createCourse,
    createProgram,
    getCourseById,
    getProgramById,
    listCourses,
    listPrograms,
    updateCourse,
    updateProgram,
  } = await import('../src/services/catalog.service.ts');

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const password = `Gl34!Pass${stamp}`;
  const emails = {
    academic: `gl34-academic-${stamp}@example.com`,
    admin: `gl34-admin-${stamp}@example.com`,
    advisor: `gl34-advisor-${stamp}@example.com`,
    cashier: `gl34-cashier-${stamp}@example.com`,
  };

  const created = {
    userIds: [],
    programId: null,
    courseId: null,
  };

  try {
    created.userIds.push(
      await createAuthUserWithProfile(
        admin,
        emails.academic,
        password,
        'GL34 Academic',
        'academic'
      ),
      await createAuthUserWithProfile(
        admin,
        emails.admin,
        password,
        'GL34 Admin',
        'admin'
      ),
      await createAuthUserWithProfile(
        admin,
        emails.advisor,
        password,
        'GL34 Advisor',
        'advisor'
      ),
      await createAuthUserWithProfile(
        admin,
        emails.cashier,
        password,
        'GL34 Cashier',
        'cashier'
      )
    );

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

    // 1. Học vụ tạo chương trình & khóa học
    const program = await createProgram(academicClient, {
      name: `GL34 Program ${stamp}`,
      description: 'Chương trình kiểm thử GL-34',
      isActive: true,
    });
    created.programId = program.id;

    const courseCode = `GL34-${stamp}`;
    const course = await createCourse(academicClient, {
      programId: program.id,
      code: courseCode,
      name: `GL34 Course ${stamp}`,
      description: 'Khóa học kiểm thử GL-34',
      level: 'Intermediate',
      durationWeeks: 10,
      listPrice: 4500000,
      isActive: true,
    });
    created.courseId = course.id;

    // 2. Trùng mã khóa học phải trả CONFLICT
    await assert.rejects(
      () =>
        createCourse(academicClient, {
          programId: program.id,
          code: courseCode,
          name: 'Duplicate Code',
          description: null,
          level: 'Beginner',
          durationWeeks: 8,
          listPrice: 3000000,
          isActive: true,
        }),
      (err) => err?.code === 'CONFLICT'
    );

    // 3. Admin & Tư vấn xem được danh sách và chi tiết; Admin không chạm enrollments
    const adminDetail = await getCourseById(adminClient, course.id, {
      includeEnrollmentStats: false,
    });
    assert.equal(adminDetail.code, courseCode);
    assert.equal(adminDetail.enrollment_count, null);

    const advisorList = await listCourses(advisorClient, {
      page: 1,
      pageSize: 10,
      search: courseCode,
    });
    assert.equal(advisorList.items.length, 1);

    const progDetail = await getProgramById(advisorClient, program.id);
    assert.equal(progDetail.course_count, 1);

    // 4. Tư vấn & Thu ngân bị chặn ghi bởi RLS; Thu ngân đọc programs bị RLS lọc rỗng
    await assert.rejects(
      () =>
        createProgram(advisorClient, {
          name: 'Blocked Advisor Program',
          description: null,
          isActive: true,
        }),
      (err) => err?.code === 'FORBIDDEN'
    );
    const cashierPrograms = await listPrograms(cashierClient, {
      page: 1,
      pageSize: 10,
    });
    assert.equal(cashierPrograms.items.length, 0);
    await assert.rejects(
      () =>
        createProgram(cashierClient, {
          name: 'Blocked Cashier Program',
          description: null,
          isActive: true,
        }),
      (err) => err?.code === 'FORBIDDEN'
    );

    // 5. Học vụ đổi học phí & ngừng hoạt động (BR03, BR09) -> public_courses tự ẩn
    const updated = await updateCourse(academicClient, course.id, {
      listPrice: 4800000,
      isActive: false,
    });
    assert.equal(updated.list_price, 4800000);
    assert.equal(updated.is_active, false);

    const anonClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: pubCourses } = await anonClient
      .from('public_courses')
      .select('id')
      .eq('id', course.id);
    assert.equal((pubCourses ?? []).length, 0);

    await updateProgram(academicClient, program.id, { isActive: false });
    console.log('[GL-34 Live] Tất cả kịch bản CRUD & RLS catalog đạt 100%.');
  } finally {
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
  console.error('[GL-34 Live] Lỗi kiểm thử:', error);
  process.exitCode = 1;
});
