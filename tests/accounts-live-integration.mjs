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

async function main() {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.log(
      '[GL-31 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const {
    AccountServiceError,
    createAccount,
    getAccountById,
    listAccounts,
    updateAccount,
  } = await import('@/services/accounts.service');
  const { signInWithEmailPassword } = await import('@/services/auth.service');

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const initialPassword = `Gl31Init!${stamp}`;
  const resetPassword = `Gl31New!${stamp}`;
  const adminEmail = `gl31-admin-${stamp}@example.com`;
  const staffEmail = `gl31-staff-${stamp}@example.com`;
  const createdIds = [];

  try {
    const { data: adminAuth, error: adminAuthErr } =
      await adminClient.auth.admin.createUser({
        email: adminEmail,
        password: initialPassword,
        email_confirm: true,
      });
    if (adminAuthErr || !adminAuth.user) {
      throw adminAuthErr ?? new Error('Không tạo được admin test');
    }
    const adminId = adminAuth.user.id;
    createdIds.push(adminId);

    const { error: adminProfileErr } = await adminClient
      .from('profiles')
      .insert({
        id: adminId,
        full_name: 'GL31 Test Admin',
        role: 'admin',
        is_active: true,
      });
    if (adminProfileErr) {
      throw adminProfileErr;
    }

    const adminActor = { id: adminId, role: 'admin', isActive: true };

    // 1. Tạo tài khoản nhân viên mới
    const createdStaff = await createAccount(adminActor, {
      fullName: 'GL31 Staff',
      email: staffEmail,
      role: 'advisor',
      password: initialPassword,
    });
    createdIds.push(createdStaff.id);
    assert.equal(createdStaff.role, 'advisor');
    assert.equal(createdStaff.is_active, true);

    // 2. Đăng nhập thành công với tài khoản vừa cấp
    const anon1 = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const login1 = await signInWithEmailPassword(anon1, {
      email: staffEmail,
      password: initialPassword,
    });
    assert.equal(login1.user.role, 'advisor');

    // 3. Tra cứu danh sách & chi tiết
    const listed = await listAccounts(adminActor, {
      page: 1,
      pageSize: 10,
      search: staffEmail,
    });
    assert.equal(listed.items.length, 1);
    const detail = await getAccountById(adminActor, createdStaff.id);
    assert.equal(detail.email, staffEmail);

    // 4. Đổi vai trò sang academic
    const roleUpdated = await updateAccount(adminActor, createdStaff.id, {
      role: 'academic',
      fullName: 'GL31 Staff Updated',
    });
    assert.equal(roleUpdated.role, 'academic');
    assert.equal(roleUpdated.full_name, 'GL31 Staff Updated');

    // 5. Đặt lại mật khẩu: mật khẩu cũ thất bại, mật khẩu mới thành công
    await updateAccount(adminActor, createdStaff.id, {
      password: resetPassword,
    });
    const anonOld = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await assert.rejects(() =>
      signInWithEmailPassword(anonOld, {
        email: staffEmail,
        password: initialPassword,
      })
    );
    const anonNew = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const loginNew = await signInWithEmailPassword(anonNew, {
      email: staffEmail,
      password: resetPassword,
    });
    assert.equal(loginNew.user.role, 'academic');

    // 6. Khóa tài khoản -> bị chặn đăng nhập
    const locked = await updateAccount(adminActor, createdStaff.id, {
      isActive: false,
    });
    assert.equal(locked.is_active, false);
    const anonLocked = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await assert.rejects(() =>
      signInWithEmailPassword(anonLocked, {
        email: staffEmail,
        password: resetPassword,
      })
    );

    // 7. Mở khóa tài khoản -> đăng nhập lại thành công
    const unlocked = await updateAccount(adminActor, createdStaff.id, {
      isActive: true,
    });
    assert.equal(unlocked.is_active, true);
    const anonUnlocked = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const loginUnlocked = await signInWithEmailPassword(anonUnlocked, {
      email: staffEmail,
      password: resetPassword,
    });
    assert.equal(loginUnlocked.user.role, 'academic');

    // 8. Chặn tự khóa / tự đổi vai trò & chặn non-admin
    await assert.rejects(
      () => updateAccount(adminActor, adminId, { isActive: false }),
      (err) => err instanceof AccountServiceError && err.code === 'CONFLICT'
    );
    await assert.rejects(
      () =>
        listAccounts(
          { id: createdStaff.id, role: 'academic', isActive: true },
          { page: 1, pageSize: 10 }
        ),
      (err) => err instanceof AccountServiceError && err.code === 'FORBIDDEN'
    );

    console.log('[GL-31 Live] Toàn bộ kiểm thử quản lý tài khoản ĐẠT.');
  } finally {
    if (createdIds.length > 0) {
      await adminClient.from('profiles').delete().in('id', createdIds);
      for (const id of createdIds) {
        await adminClient.auth.admin.deleteUser(id);
      }
    }
  }
}

main().catch((err) => {
  console.error('[GL-31 Live] Lỗi:', err);
  process.exitCode = 1;
});
