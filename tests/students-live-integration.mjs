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
      '[GL-37 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const {
    createStudent,
    getStudentById,
    listStudents,
    updateStudent,
  } = await import('../src/services/students.service.ts');

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const password = `Gl37!Pass${stamp}`;
  const emails = {
    advisor: `gl37-advisor-${stamp}@example.com`,
    academic: `gl37-academic-${stamp}@example.com`,
    cashier: `gl37-cashier-${stamp}@example.com`,
    admin: `gl37-admin-${stamp}@example.com`,
  };

  const created = {
    userIds: [],
    studentId: null,
  };

  try {
    const advisorId = await createAuthUserWithProfile(
      admin,
      emails.advisor,
      password,
      'GL37 Advisor',
      'advisor'
    );
    const academicId = await createAuthUserWithProfile(
      admin,
      emails.academic,
      password,
      'GL37 Academic',
      'academic'
    );
    const cashierId = await createAuthUserWithProfile(
      admin,
      emails.cashier,
      password,
      'GL37 Cashier',
      'cashier'
    );
    const adminId = await createAuthUserWithProfile(
      admin,
      emails.admin,
      password,
      'GL37 Admin',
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

    // 1. Tư vấn tạo hồ sơ học viên
    const studentCode = `HV-GL37-${stamp}`;
    const student = await createStudent(
      advisorClient,
      {
        studentCode,
        fullName: `Học viên GL37 ${stamp}`,
        dateOfBirth: '2012-05-10',
        phone: '0909111222',
        email: `hv-gl37-${stamp}@example.com`,
      },
      advisorId
    );
    created.studentId = student.id;
    assert.equal(student.student_code, studentCode);

    // Trùng mã -> CONFLICT
    await assert.rejects(
      () =>
        createStudent(
          advisorClient,
          {
            studentCode,
            fullName: 'Trùng mã',
            dateOfBirth: '2005-01-01',
            phone: null,
            email: null,
          },
          advisorId
        ),
      (err) => err?.code === 'CONFLICT'
    );

    // 2. Học vụ xem được chi tiết đầy đủ nhưng bị RLS chặn ghi
    const academicDetail = await getStudentById(
      academicClient,
      'academic',
      student.id
    );
    assert.equal(academicDetail.student_code, studentCode);
    assert.equal('date_of_birth' in academicDetail, true);

    await assert.rejects(
      () =>
        updateStudent(academicClient, student.id, {
          fullName: 'Blocked Academic Update',
        }),
      (err) => err?.code === 'FORBIDDEN' || err?.code === 'NOT_FOUND'
    );

    // 3. Thu ngân chỉ xem đúng 4 cột từ cashier_students và bị chặn lọc nhóm tuổi / ghi
    const cashierList = await listStudents(cashierClient, 'cashier', {
      page: 1,
      pageSize: 10,
      search: studentCode,
    });
    assert.equal(cashierList.items.length, 1);
    assert.deepEqual(Object.keys(cashierList.items[0]).sort(), [
      'full_name',
      'id',
      'phone',
      'student_code',
    ]);

    const cashierDetail = await getStudentById(
      cashierClient,
      'cashier',
      student.id
    );
    assert.deepEqual(Object.keys(cashierDetail).sort(), [
      'full_name',
      'id',
      'phone',
      'student_code',
    ]);

    await assert.rejects(
      () =>
        listStudents(cashierClient, 'cashier', {
          page: 1,
          pageSize: 10,
          ageGroup: 'minor',
        }),
      (err) => err?.code === 'FORBIDDEN'
    );

    await assert.rejects(
      () =>
        createStudent(
          cashierClient,
          {
            studentCode: `HV-BLK-${stamp}`,
            fullName: 'Blocked Cashier',
            dateOfBirth: '2005-01-01',
            phone: null,
            email: null,
          },
          cashierId
        ),
      (err) => err?.code === 'FORBIDDEN'
    );

    // 4. Admin bị chặn đọc/ghi học viên qua RLS và service
    await assert.rejects(
      () =>
        listStudents(adminClient, 'admin', {
          page: 1,
          pageSize: 10,
        }),
      (err) => err?.code === 'FORBIDDEN'
    );
    const adminRawStudents = await adminClient
      .from('students')
      .select('id')
      .eq('id', student.id);
    assert.equal((adminRawStudents.data ?? []).length, 0);

    // 5. Tư vấn cập nhật hồ sơ thành công
    const updated = await updateStudent(advisorClient, student.id, {
      phone: '0909333444',
    });
    assert.equal(updated.phone, '0909333444');

    console.log(
      '[GL-37 Live] Tất cả kịch bản CRUD & phân quyền 3 mức học viên đạt 100%.'
    );
  } finally {
    if (created.studentId) {
      await admin.from('students').delete().eq('id', created.studentId);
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
  console.error('[GL-37 Live] Lỗi kiểm thử:', error);
  process.exitCode = 1;
});
