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
      '[GL-35 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const {
    createTeacher,
    getTeacherById,
    listTeachers,
    updateTeacher,
  } = await import('../src/services/teachers.service.ts');

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const password = `Gl35!Pass${stamp}`;
  const emails = {
    academic: `gl35-academic-${stamp}@example.com`,
    admin: `gl35-admin-${stamp}@example.com`,
    advisor: `gl35-advisor-${stamp}@example.com`,
    cashier: `gl35-cashier-${stamp}@example.com`,
  };

  const created = {
    userIds: [],
    teacherId: null,
  };

  try {
    created.userIds.push(
      await createAuthUserWithProfile(
        admin,
        emails.academic,
        password,
        'GL35 Academic',
        'academic'
      ),
      await createAuthUserWithProfile(
        admin,
        emails.admin,
        password,
        'GL35 Admin',
        'admin'
      ),
      await createAuthUserWithProfile(
        admin,
        emails.advisor,
        password,
        'GL35 Advisor',
        'advisor'
      ),
      await createAuthUserWithProfile(
        admin,
        emails.cashier,
        password,
        'GL35 Cashier',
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

    // 1. Học vụ thêm giáo viên
    const teacherName = `Đỗ Ngọc Lan ${stamp}`;
    const teacher = await createTeacher(academicClient, {
      fullName: teacherName,
      phone: '0901112207',
      email: `ngoclan-${stamp}@example.com`,
      expertise: 'IELTS Academic 8.5',
      isActive: true,
    });
    created.teacherId = teacher.id;
    assert.equal(teacher.full_name, teacherName);
    assert.equal(teacher.is_active, true);

    // 2. Admin & Tư vấn xem được danh sách & chi tiết, nhưng bị RLS chặn ghi
    const adminDetail = await getTeacherById(adminClient, teacher.id);
    assert.equal(adminDetail.full_name, teacherName);

    const advisorList = await listTeachers(advisorClient, {
      page: 1,
      pageSize: 10,
      search: teacherName,
    });
    assert.equal(advisorList.items.length, 1);

    await assert.rejects(
      () =>
        createTeacher(adminClient, {
          fullName: 'Blocked Admin Teacher',
          phone: null,
          email: null,
          expertise: null,
          isActive: true,
        }),
      (err) => err?.code === 'FORBIDDEN'
    );

    await assert.rejects(
      () =>
        updateTeacher(advisorClient, teacher.id, {
          expertise: 'Blocked Update',
        }),
      (err) => err?.code === 'FORBIDDEN' || err?.code === 'NOT_FOUND'
    );

    // 3. Thu ngân không đọc/ghi được teachers qua RLS
    const cashierList = await listTeachers(cashierClient, {
      page: 1,
      pageSize: 10,
    });
    assert.equal(cashierList.items.length, 0);

    await assert.rejects(
      () =>
        createTeacher(cashierClient, {
          fullName: 'Blocked Cashier Teacher',
          phone: null,
          email: null,
          expertise: null,
          isActive: true,
        }),
      (err) => err?.code === 'FORBIDDEN'
    );

    // 4. Học vụ cập nhật thông tin & chuyển sang Đã nghỉ
    const updated = await updateTeacher(academicClient, teacher.id, {
      email: `lan.do-${stamp}@example.com`,
      isActive: false,
    });
    assert.equal(updated.email, `lan.do-${stamp}@example.com`);
    assert.equal(updated.is_active, false);

    console.log('[GL-35 Live] Tất cả kịch bản CRUD & RLS giáo viên đạt 100%.');
  } finally {
    if (created.teacherId) {
      await admin.from('teachers').delete().eq('id', created.teacherId);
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
  console.error('[GL-35 Live] Lỗi kiểm thử:', error);
  process.exitCode = 1;
});
