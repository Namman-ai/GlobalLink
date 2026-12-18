import './register-alias.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { createClient } from '@supabase/supabase-js';
import {
  DEFAULT_SEED_PASSWORD,
  SEED_ACCOUNTS,
} from '../scripts/seed-data.mjs';
import { loadEnvFiles, runSeed } from '../scripts/seed.mjs';

class CookieJar {
  #cookies = new Map();

  applyResponse(response) {
    const setCookies =
      typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : [];

    for (const rawHeader of setCookies) {
      const segments = rawHeader.split(';').map((part) => part.trim());
      const [nameValue, ...attributes] = segments;
      if (!nameValue) {
        continue;
      }

      const eqIndex = nameValue.indexOf('=');
      if (eqIndex <= 0) {
        continue;
      }

      const name = nameValue.slice(0, eqIndex).trim();
      const value = nameValue.slice(eqIndex + 1);

      let shouldDelete = false;
      for (const attr of attributes) {
        const lower = attr.toLowerCase();
        if (lower.startsWith('max-age=')) {
          const maxAge = Number(attr.slice('max-age='.length));
          if (Number.isFinite(maxAge) && maxAge <= 0) {
            shouldDelete = true;
          }
        } else if (lower.startsWith('expires=')) {
          const expiresAt = Date.parse(attr.slice('expires='.length));
          if (!Number.isNaN(expiresAt) && expiresAt <= Date.now()) {
            shouldDelete = true;
          }
        }
      }

      if (shouldDelete || value === '') {
        this.#cookies.delete(name);
      } else {
        this.#cookies.set(name, value);
      }
    }
  }

  toHeader() {
    if (this.#cookies.size === 0) {
      return undefined;
    }
    return Array.from(this.#cookies.entries())
      .map(([name, value]) => `${name}=${value}`)
      .join('; ');
  }
}

async function fetchWithJar(url, jar, init = {}) {
  const headers = new Headers(init.headers ?? {});
  const cookieHeader = jar.toHeader();
  if (cookieHeader) {
    headers.set('Cookie', cookieHeader);
  }

  const response = await fetch(url, {
    ...init,
    headers,
  });
  jar.applyResponse(response);
  return response;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(() => reject(new Error('Không lấy được cổng trống')));
        return;
      }
      const { port } = address;
      server.close((err) => {
        if (err) {
          reject(err);
        } else {
          resolve(port);
        }
      });
    });
  });
}

async function waitForServerReady(baseUrl, childProcess, getLogs, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (childProcess.exitCode !== null) {
      throw new Error(
        `Next.js dev server thoát sớm (code=${childProcess.exitCode}). Logs:\n${getLogs()}`
      );
    }

    try {
      const res = await fetch(`${baseUrl}/login`, { redirect: 'manual' });
      if (res.status === 200) {
        return;
      }
    } catch {
      // Server chưa mở cổng xong, tiếp tục đợi
    }

    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  throw new Error(
    `Quá thời gian chờ Next.js dev server sẵn sàng (${timeoutMs}ms). Logs:\n${getLogs()}`
  );
}

async function startNextServer(supabaseUrl, anonKey) {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const logs = [];

  const child = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['next', 'dev', '-H', '127.0.0.1', '-p', String(port)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  child.stdout?.on('data', (chunk) => logs.push(chunk.toString()));
  child.stderr?.on('data', (chunk) => logs.push(chunk.toString()));

  await waitForServerReady(baseUrl, child, () => logs.join(''));

  return {
    baseUrl,
    async stop() {
      if (child.exitCode === null) {
        child.kill('SIGTERM');
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            if (child.exitCode === null) {
              child.kill('SIGKILL');
            }
            resolve();
          }, 5000);
          child.once('exit', () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
    },
  };
}

async function createTempInactiveUser(admin, email, password) {
  const { data: userData, error: userErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (userErr || !userData.user) {
    throw new Error(`Không tạo được tài khoản khóa test: ${userErr?.message}`);
  }

  const userId = userData.user.id;
  const { error: profileErr } = await admin.from('profiles').insert({
    id: userId,
    full_name: 'GL29 Tài khoản khóa',
    role: 'advisor',
    is_active: false,
  });
  if (profileErr) {
    await admin.auth.admin.deleteUser(userId);
    throw profileErr;
  }

  return userId;
}

async function main() {
  loadEnvFiles();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const seedPassword =
    process.env.SEED_DEFAULT_PASSWORD || DEFAULT_SEED_PASSWORD;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.log(
      '[GL-29 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const anonClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  const inactiveEmail = `gl29-inactive-${stamp}@example.com`;
  let inactiveUserId = null;
  let spawnedServer = null;

  try {
    // 1. Seed idempotent 4 tài khoản mẫu chuẩn
    const seedSummary = await runSeed({ admin, password: seedPassword });
    assert.equal(seedSummary.accounts.length, 4);

    // 2. Tạo 1 tài khoản nội bộ đang bị khóa (is_active = false) để kiểm thử từ chối đăng nhập
    inactiveUserId = await createTempInactiveUser(
      admin,
      inactiveEmail,
      seedPassword
    );

    const baseUrl = process.env.APP_BASE_URL
      ? process.env.APP_BASE_URL.replace(/\/$/, '')
      : (spawnedServer = await startNextServer(supabaseUrl, anonKey)).baseUrl;

    // 3. Kiểm tra khi chưa đăng nhập
    const unauthJar = new CookieJar();
    const unauthMe = await fetchWithJar(`${baseUrl}/api/me`, unauthJar);
    assert.equal(unauthMe.status, 401);
    const unauthMeJson = await unauthMe.json();
    assert.equal(unauthMeJson.error?.code, 'UNAUTHORIZED');

    const unauthStudents = await fetchWithJar(`${baseUrl}/students`, unauthJar, {
      redirect: 'manual',
    });
    assert.equal(unauthStudents.status, 307);
    assert.ok(
      (unauthStudents.headers.get('location') ?? '').endsWith(
        '/login?next=%2Fstudents'
      )
    );

    const loginPageRes = await fetchWithJar(`${baseUrl}/login`, unauthJar);
    assert.equal(loginPageRes.status, 200);
    const loginHtml = await loginPageRes.text();
    assert.match(loginHtml, /nhân viên học vụ/);
    assert.doesNotMatch(loginHtml, /giảng viên/i);

    // 4. Kiểm tra sai mật khẩu -> 401, no-store, và không tạo phiên
    const wrongJar = new CookieJar();
    const wrongLoginRes = await fetchWithJar(
      `${baseUrl}/api/auth/login`,
      wrongJar,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'advisor@globallink.edu.vn',
          password: 'WrongPassword@123',
        }),
      }
    );
    assert.equal(wrongLoginRes.status, 401);
    assert.equal(wrongLoginRes.headers.get('cache-control'), 'no-store');
    const wrongLoginJson = await wrongLoginRes.json();
    assert.equal(wrongLoginJson.error?.code, 'UNAUTHORIZED');

    const meAfterWrong = await fetchWithJar(`${baseUrl}/api/me`, wrongJar);
    assert.equal(meAfterWrong.status, 401);

    // 5. Kiểm tra tài khoản bị khóa (is_active = false) -> 403, no-store, và không giữ cookie phiên
    const inactiveJar = new CookieJar();
    const inactiveLoginRes = await fetchWithJar(
      `${baseUrl}/api/auth/login`,
      inactiveJar,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: inactiveEmail,
          password: seedPassword,
        }),
      }
    );
    assert.equal(inactiveLoginRes.status, 403);
    assert.equal(inactiveLoginRes.headers.get('cache-control'), 'no-store');
    const inactiveLoginJson = await inactiveLoginRes.json();
    assert.equal(inactiveLoginJson.error?.code, 'FORBIDDEN');

    const meAfterInactive = await fetchWithJar(
      `${baseUrl}/api/me`,
      inactiveJar
    );
    assert.equal(meAfterInactive.status, 401);

    // 6. Kiểm thử trọn vòng đời cho cả 4 vai trò nội bộ
    const roleSpecs = {
      admin: {
        next: '//evil.example',
        expectedRedirect: '/admin/accounts',
        defaultRoute: '/admin/accounts',
        allowedRoute: '/admin/accounts',
        forbiddenRoute: '/payments/new',
      },
      academic: {
        next: undefined,
        expectedRedirect: '/classes',
        defaultRoute: '/classes',
        allowedRoute: '/classes',
        forbiddenRoute: '/admin/accounts',
      },
      advisor: {
        next: '/students?page=2',
        expectedRedirect: '/students?page=2',
        defaultRoute: '/students',
        allowedRoute: '/students',
        forbiddenRoute: '/payments/new',
      },
      cashier: {
        next: '/admin/accounts',
        expectedRedirect: '/payments/new',
        defaultRoute: '/payments/new',
        allowedRoute: '/payments/new',
        forbiddenRoute: '/admin/accounts',
      },
    };

    for (const account of SEED_ACCOUNTS) {
      const spec = roleSpecs[account.role];
      const jar = new CookieJar();

      const loginRes = await fetchWithJar(`${baseUrl}/api/auth/login`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: account.email,
          password: seedPassword,
          ...(spec.next !== undefined ? { next: spec.next } : {}),
        }),
      });
      assert.equal(
        loginRes.status,
        200,
        `Đăng nhập thất bại cho ${account.email}`
      );
      assert.equal(loginRes.headers.get('cache-control'), 'no-store');
      const loginJson = await loginRes.json();
      assert.equal(loginJson.data?.user?.role, account.role);
      assert.equal(loginJson.data?.redirectTo, spec.expectedRedirect);

      const meRes = await fetchWithJar(`${baseUrl}/api/me`, jar);
      assert.equal(meRes.status, 200);
      const meJson = await meRes.json();
      assert.equal(meJson.data?.role, account.role);
      assert.equal(meJson.data?.email, account.email);
      assert.equal(meJson.data?.isActive, true);

      // Đã đăng nhập -> vào /login sẽ bị chuyển về trang mặc định của vai trò
      const alreadyLoggedIn = await fetchWithJar(`${baseUrl}/login`, jar, {
        redirect: 'manual',
      });
      assert.equal(alreadyLoggedIn.status, 307);
      assert.ok(
        (alreadyLoggedIn.headers.get('location') ?? '').endsWith(
          spec.defaultRoute
        ),
        `Vai trò ${account.role} phải chuyển từ /login sang ${spec.defaultRoute}`
      );

      // Truy cập trang thuộc quyền -> 200
      const allowedPage = await fetchWithJar(
        `${baseUrl}${spec.allowedRoute}`,
        jar,
        { redirect: 'manual' }
      );
      assert.equal(
        allowedPage.status,
        200,
        `Vai trò ${account.role} phải vào được ${spec.allowedRoute}`
      );

      // Truy cập trang ngoài quyền -> 307 /forbidden
      const forbiddenPage = await fetchWithJar(
        `${baseUrl}${spec.forbiddenRoute}`,
        jar,
        { redirect: 'manual' }
      );
      assert.equal(forbiddenPage.status, 307);
      assert.ok(
        (forbiddenPage.headers.get('location') ?? '').endsWith('/forbidden'),
        `Vai trò ${account.role} vào ${spec.forbiddenRoute} phải chuyển sang /forbidden`
      );

      // Đăng xuất -> 200, no-store, /api/me trả 401, vào trang nội bộ chuyển về /login
      const logoutRes = await fetchWithJar(`${baseUrl}/api/auth/logout`, jar, {
        method: 'POST',
      });
      assert.equal(logoutRes.status, 200);
      assert.equal(logoutRes.headers.get('cache-control'), 'no-store');
      const logoutJson = await logoutRes.json();
      assert.deepEqual(logoutJson.data, { loggedOut: true });

      const meAfterLogout = await fetchWithJar(`${baseUrl}/api/me`, jar);
      assert.equal(meAfterLogout.status, 401);

      const pageAfterLogout = await fetchWithJar(
        `${baseUrl}${spec.allowedRoute}`,
        jar,
        { redirect: 'manual' }
      );
      assert.equal(pageAfterLogout.status, 307);
      assert.ok(
        (pageAfterLogout.headers.get('location') ?? '').includes('/login?next='),
        `Sau khi đăng xuất, ${spec.allowedRoute} phải chuyển về /login?next=`
      );
    }

    // 7. Kiểm tra tắt tự đăng ký công khai (NFR01) trên Supabase Auth thật
    const signupRes = await anonClient.auth.signUp({
      email: `gl29-signup-${stamp}@example.com`,
      password: seedPassword,
    });
    assert.ok(
      signupRes.error,
      'NFR01: Không được phép tự đăng ký công khai trên Supabase Auth'
    );

    console.log(
      '[GL-29 Live] Toàn bộ kiểm thử đăng nhập, điều hướng vai trò, tài khoản khóa, đăng xuất và chặn tự đăng ký trên Supabase local ĐẠT.'
    );
  } finally {
    if (spawnedServer) {
      await spawnedServer.stop();
    }
    if (inactiveUserId) {
      await admin.from('profiles').delete().eq('id', inactiveUserId);
      await admin.auth.admin.deleteUser(inactiveUserId);
    }
  }
}

main().catch((err) => {
  console.error('[GL-29 Live] Lỗi:', err);
  process.exitCode = 1;
});
