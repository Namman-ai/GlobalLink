import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_SEED_PASSWORD,
  SEED_ACCOUNTS,
  SEED_CLASSES,
  SEED_CONSULT_REQUESTS,
  SEED_COURSES,
  SEED_ENROLLMENTS,
  SEED_GUARDIANS,
  SEED_PAYMENTS,
  SEED_PROGRAMS,
  SEED_STUDENTS,
  SEED_TEACHERS,
  validateSeedDataset,
} from './seed-data.mjs';

/**
 * @typedef {{
 *   info: (message: string) => void;
 * }} SeedLogger
 *
 * @typedef {{
 *   role: import('./seed-data.mjs').SeedRole;
 *   email: string;
 *   fullName: string;
 *   userId: string;
 *   action: 'created' | 'updated';
 * }} SeededAccountResult
 *
 * @typedef {{
 *   accounts: SeededAccountResult[];
 *   counts: {
 *     programs: number;
 *     courses: number;
 *     teachers: number;
 *     classesInserted: number;
 *     classesUpdated: number;
 *     students: number;
 *     guardians: number;
 *     enrollmentsInserted: number;
 *     enrollmentsSkipped: number;
 *     paymentsInserted: number;
 *     paymentsSkipped: number;
 *     consultRequests: number;
 *   };
 * }} SeedRunSummary
 */

/**
 * Nạp biến môi trường từ `.env.local` và `.env` (không ghi đè biến đã có trong `process.env`).
 *
 * @param {string} [cwd]
 */
export function loadEnvFiles(cwd = process.cwd()) {
  for (const fileName of ['.env.local', '.env']) {
    const envPath = path.resolve(cwd, fileName);
    if (!fs.existsSync(envPath)) {
      continue;
    }

    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        continue;
      }

      const eqIndex = trimmed.indexOf('=');
      if (eqIndex <= 0) {
        continue;
      }

      const key = trimmed.slice(0, eqIndex).trim();
      const rawValue = trimmed.slice(eqIndex + 1).trim();
      const value = rawValue.replace(/^['"]|['"]$/g, '');

      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  }
}

/**
 * @param {{ message?: string } | null | undefined} error
 * @param {string} context
 */
function assertNoDbError(error, context) {
  if (error) {
    throw new Error(`${context}: ${error.message ?? 'Lỗi không xác định'}`);
  }
}

/**
 * Lấy toàn bộ danh sách auth users hiện có để tìm theo email (phân trang an toàn).
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} admin
 * @returns {Promise<Map<string, { id: string; email?: string }>>}
 */
async function listExistingUsersByEmail(admin) {
  /** @type {Map<string, { id: string; email?: string }>} */
  const usersByEmail = new Map();
  const perPage = 200;
  let page = 1;

  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    assertNoDbError(error, 'Không thể đọc danh sách auth.users');

    const users = data?.users ?? [];
    for (const user of users) {
      if (user.email) {
        usersByEmail.set(user.email.toLowerCase(), user);
      }
    }

    if (users.length < perPage) {
      break;
    }
    page += 1;
  }

  return usersByEmail;
}

/**
 * Chạy seed dữ liệu mẫu hoàn toàn idempotent qua Supabase Service Role client.
 *
 * @param {{
 *   admin: import('@supabase/supabase-js').SupabaseClient;
 *   password?: string;
 *   logger?: SeedLogger;
 * }} options
 * @returns {Promise<SeedRunSummary>}
 */
export async function runSeed({
  admin,
  password = DEFAULT_SEED_PASSWORD,
  logger = console,
}) {
  if (!admin) {
    throw new Error('Thiếu Supabase admin client khi gọi runSeed().');
  }
  if (typeof password !== 'string' || password.length < 6) {
    throw new Error('Mật khẩu seed phải có ít nhất 6 ký tự.');
  }

  validateSeedDataset();

  // 1. Tạo / đồng bộ 4 tài khoản mẫu qua Supabase Auth Admin API + bảng profiles
  const existingUsersByEmail = await listExistingUsersByEmail(admin);
  /** @type {Record<import('./seed-data.mjs').SeedRole, string>} */
  const accountIds = {
    admin: '',
    academic: '',
    advisor: '',
    cashier: '',
  };
  /** @type {SeededAccountResult[]} */
  const accountsSummary = [];

  for (const account of SEED_ACCOUNTS) {
    const normalizedEmail = account.email.toLowerCase();
    const existingUser = existingUsersByEmail.get(normalizedEmail);

    let userId = '';
    /** @type {'created' | 'updated'} */
    let action = 'created';

    if (existingUser) {
      const { data: updated, error: updateErr } =
        await admin.auth.admin.updateUserById(existingUser.id, {
          password,
          email_confirm: true,
          user_metadata: { full_name: account.fullName },
        });
      assertNoDbError(
        updateErr,
        `Không thể cập nhật tài khoản ${account.email}`
      );
      userId = updated.user?.id ?? existingUser.id;
      action = 'updated';
    } else {
      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email: account.email,
          password,
          email_confirm: true,
          user_metadata: { full_name: account.fullName },
        });
      assertNoDbError(createErr, `Không thể tạo tài khoản ${account.email}`);
      if (!created.user?.id) {
        throw new Error(`Supabase Auth không trả về id cho ${account.email}`);
      }
      userId = created.user.id;
      action = 'created';
    }

    const { error: profileErr } = await admin.from('profiles').upsert(
      {
        id: userId,
        full_name: account.fullName,
        role: account.role,
        is_active: account.isActive,
      },
      { onConflict: 'id' }
    );
    assertNoDbError(profileErr, `Không thể upsert profile cho ${account.email}`);

    accountIds[account.role] = userId;
    accountsSummary.push({
      role: account.role,
      email: account.email,
      fullName: account.fullName,
      userId,
      action,
    });
  }

  // 2. Chương trình, khóa học, giáo viên
  const { error: programsErr } = await admin
    .from('programs')
    .upsert([...SEED_PROGRAMS], { onConflict: 'id' });
  assertNoDbError(programsErr, 'Không thể seed bảng programs');

  const { error: coursesErr } = await admin
    .from('courses')
    .upsert([...SEED_COURSES], { onConflict: 'id' });
  assertNoDbError(coursesErr, 'Không thể seed bảng courses');

  const { error: teachersErr } = await admin
    .from('teachers')
    .upsert([...SEED_TEACHERS], { onConflict: 'id' });
  assertNoDbError(teachersErr, 'Không thể seed bảng teachers');

  // 3. Lớp học: giữ nguyên status hiện tại nếu lớp đã tồn tại để tôn trọng trigger enforce_class_status
  const classIds = SEED_CLASSES.map((c) => c.id);
  const { data: existingClasses, error: classQueryErr } = await admin
    .from('classes')
    .select('id, code, teacher_id, max_students, status')
    .in('id', classIds);
  assertNoDbError(classQueryErr, 'Không thể kiểm tra danh sách lớp hiện có');

  const existingClassById = new Map(
    (existingClasses ?? []).map((row) => [row.id, row])
  );

  const classesToInsert = [];
  const classesToUpdate = [];

  for (const cls of SEED_CLASSES) {
    const existing = existingClassById.get(cls.id);
    if (!existing) {
      classesToInsert.push({
        ...cls,
        created_by: accountIds.academic,
      });
    } else {
      classesToUpdate.push({
        id: cls.id,
        payload: {
          course_id: cls.course_id,
          teacher_id: cls.teacher_id ?? existing.teacher_id ?? null,
          start_date: cls.start_date,
          max_students: Math.max(
            Number(existing.max_students ?? 0),
            cls.max_students
          ),
          schedule_text: cls.schedule_text,
          created_by: accountIds.academic,
        },
      });
    }
  }

  if (classesToInsert.length > 0) {
    const { error: insertClassErr } = await admin
      .from('classes')
      .insert(classesToInsert);
    assertNoDbError(insertClassErr, 'Không thể chèn lớp học mẫu');
  }

  for (const item of classesToUpdate) {
    const { error: updateClassErr } = await admin
      .from('classes')
      .update(item.payload)
      .eq('id', item.id);
    assertNoDbError(
      updateClassErr,
      `Không thể cập nhật lớp học mẫu (${item.id})`
    );
  }

  // 4. Học viên và phụ huynh / người giám hộ
  const studentRows = SEED_STUDENTS.map((student) => ({
    ...student,
    created_by: accountIds.advisor,
  }));
  const { error: studentsErr } = await admin
    .from('students')
    .upsert(studentRows, { onConflict: 'id' });
  assertNoDbError(studentsErr, 'Không thể seed bảng students');

  const orderedGuardians = [...SEED_GUARDIANS].sort(
    (a, b) => Number(b.is_active) - Number(a.is_active)
  );
  const { error: guardiansErr } = await admin
    .from('guardians')
    .upsert(orderedGuardians, { onConflict: 'id' });
  assertNoDbError(guardiansErr, 'Không thể seed bảng guardians');

  // 5. Đăng ký lớp: chỉ chèn bản ghi chưa có để giữ nguyên snapshot applied_fee (BR09)
  const enrollmentIds = SEED_ENROLLMENTS.map((e) => e.id);
  const { data: existingEnrollmentsById, error: enrByIdErr } = await admin
    .from('enrollments')
    .select('id, student_id, class_id')
    .in('id', enrollmentIds);
  assertNoDbError(enrByIdErr, 'Không thể kiểm tra đăng ký theo id');

  const { data: existingEnrollmentsByClass, error: enrByClassErr } = await admin
    .from('enrollments')
    .select('id, student_id, class_id')
    .in('class_id', classIds);
  assertNoDbError(enrByClassErr, 'Không thể kiểm tra đăng ký theo lớp');

  const existingEnrollmentIds = new Set();
  const existingEnrollmentByPair = new Map();
  for (const row of [
    ...(existingEnrollmentsById ?? []),
    ...(existingEnrollmentsByClass ?? []),
  ]) {
    existingEnrollmentIds.add(row.id);
    existingEnrollmentByPair.set(`${row.student_id}:${row.class_id}`, row.id);
  }

  const enrollmentsToInsert = [];
  for (const enrollment of SEED_ENROLLMENTS) {
    const pairKey = `${enrollment.student_id}:${enrollment.class_id}`;
    if (
      existingEnrollmentIds.has(enrollment.id) ||
      existingEnrollmentByPair.has(pairKey)
    ) {
      continue;
    }
    enrollmentsToInsert.push({
      ...enrollment,
      created_by: accountIds.advisor,
    });
  }

  if (enrollmentsToInsert.length > 0) {
    const { error: insertEnrErr } = await admin
      .from('enrollments')
      .insert(enrollmentsToInsert);
    assertNoDbError(insertEnrErr, 'Không thể chèn đăng ký lớp mẫu');
  }

  // 6. Phiếu thu: Bảng payments bất biến (trg_payments_immutable) — TUYỆT ĐỐI chỉ INSERT bản ghi chưa có
  const paymentIds = SEED_PAYMENTS.map((p) => p.id);
  const { data: existingPayments, error: payQueryErr } = await admin
    .from('payments')
    .select('id')
    .in('id', paymentIds);
  assertNoDbError(payQueryErr, 'Không thể kiểm tra phiếu thu hiện có');

  const existingPaymentIds = new Set((existingPayments ?? []).map((p) => p.id));
  const paymentsToInsert = SEED_PAYMENTS.filter(
    (payment) => !existingPaymentIds.has(payment.id)
  ).map((payment) => ({
    ...payment,
    created_by: accountIds.cashier,
  }));

  if (paymentsToInsert.length > 0) {
    const { error: insertPayErr } = await admin
      .from('payments')
      .insert(paymentsToInsert);
    assertNoDbError(insertPayErr, 'Không thể chèn phiếu thu mẫu');
  }

  // 7. Yêu cầu tư vấn
  const consultRows = SEED_CONSULT_REQUESTS.map((consult) => ({
    ...consult,
    handled_by: consult.status === 'new' ? null : accountIds.advisor,
  }));
  const { error: consultErr } = await admin
    .from('consult_requests')
    .upsert(consultRows, { onConflict: 'id' });
  assertNoDbError(consultErr, 'Không thể seed bảng consult_requests');

  /** @type {SeedRunSummary} */
  const summary = {
    accounts: accountsSummary,
    counts: {
      programs: SEED_PROGRAMS.length,
      courses: SEED_COURSES.length,
      teachers: SEED_TEACHERS.length,
      classesInserted: classesToInsert.length,
      classesUpdated: classesToUpdate.length,
      students: studentRows.length,
      guardians: orderedGuardians.length,
      enrollmentsInserted: enrollmentsToInsert.length,
      enrollmentsSkipped: SEED_ENROLLMENTS.length - enrollmentsToInsert.length,
      paymentsInserted: paymentsToInsert.length,
      paymentsSkipped: SEED_PAYMENTS.length - paymentsToInsert.length,
      consultRequests: consultRows.length,
    },
  };

  logger.info(
    `[GL-52 Seed] Hoàn tất nạp ${summary.accounts.length} tài khoản và dữ liệu mẫu.`
  );

  return summary;
}

/**
 * Điểm vào CLI cho `npm run seed`.
 */
async function main() {
  const args = new Set(process.argv.slice(2));
  if (process.env.NODE_ENV === 'production' && !args.has('--force')) {
    console.error(
      '[GL-52 Seed] Đã chặn chạy seed ở môi trường production. Nếu thực sự muốn chạy, truyền thêm cờ --force.'
    );
    process.exitCode = 1;
    return;
  }

  loadEnvFiles();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const seedPassword =
    process.env.SEED_DEFAULT_PASSWORD || DEFAULT_SEED_PASSWORD;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      '[GL-52 Seed] Thiếu biến môi trường NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY (kiểm tra .env.local).'
    );
    process.exitCode = 1;
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const summary = await runSeed({
    admin,
    password: seedPassword,
  });

  console.log('\n=== TÀI KHOẢN MẪU GLOBAL LINK (GL-52) ===');
  console.table(
    summary.accounts.map((acc) => ({
      Vai_tro: acc.role,
      Email: acc.email,
      Ho_ten: acc.fullName,
      Trang_thai: acc.action,
      Mat_khau_dev:
        seedPassword === DEFAULT_SEED_PASSWORD
          ? DEFAULT_SEED_PASSWORD
          : '(theo SEED_DEFAULT_PASSWORD)',
    }))
  );

  console.log('=== TỔNG HỢP DỮ LIỆU MẪU ===');
  console.table(summary.counts);
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  main().catch((err) => {
    console.error('[GL-52 Seed] Thất bại:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
