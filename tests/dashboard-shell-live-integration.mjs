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
      const res = await fetch(`${baseUrl}/`, { redirect: 'manual' });
      if (res.status === 200) {
        return;
      }
    } catch {
      // Đợi server mở cổng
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

async function main() {
  loadEnvFiles();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const seedPassword =
    process.env.SEED_DEFAULT_PASSWORD || DEFAULT_SEED_PASSWORD;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.log(
      '[GL-33 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let spawnedServer = null;

  try {
    await runSeed({ admin, password: seedPassword });

    const baseUrl = process.env.APP_BASE_URL
      ? process.env.APP_BASE_URL.replace(/\/$/, '')
      : (spawnedServer = await startNextServer(supabaseUrl, anonKey)).baseUrl;

    // 1. Kiểm tra trang chủ công khai `/`
    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.match(homeHtml, /nhân viên học vụ/);
    assert.doesNotMatch(homeHtml, /giảng viên/i);
    assert.match(homeHtml, /href="\/tu-van"/);
    assert.match(homeHtml, /href="\/login"/);
    assert.doesNotMatch(homeHtml, /href="\/courses"/);

    // 2. Kiểm tra SSR dashboard shell cho từng vai trò thật
    const roleChecks = {
      admin: {
        route: '/admin/accounts',
        roleLabel: 'Quản trị viên',
        mustContainHref: ['href="/admin/accounts"', 'href="/consultations"'],
        mustNotContainHref: ['href="/payments/new"', 'href="/students"'],
      },
      academic: {
        route: '/classes',
        roleLabel: 'Học vụ',
        mustContainHref: ['href="/classes"', 'href="/courses"', 'href="/students"'],
        mustNotContainHref: ['href="/admin/accounts"', 'href="/payments/new"'],
      },
      advisor: {
        route: '/students',
        roleLabel: 'Tư vấn',
        mustContainHref: [
          'href="/students"',
          'href="/enrollments/new"',
          'href="/balances"',
        ],
        mustNotContainHref: ['href="/admin/accounts"', 'href="/payments/new"'],
      },
      cashier: {
        route: '/payments/new',
        roleLabel: 'Thu ngân',
        mustContainHref: [
          'href="/payments/new"',
          'href="/payments"',
          'href="/balances"',
        ],
        mustNotContainHref: ['href="/admin/accounts"', 'href="/courses"'],
      },
    };

    for (const account of SEED_ACCOUNTS) {
      const spec = roleChecks[account.role];
      const jar = new CookieJar();

      const loginRes = await fetchWithJar(`${baseUrl}/api/auth/login`, jar, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: account.email,
          password: seedPassword,
        }),
      });
      assert.equal(loginRes.status, 200);

      const pageRes = await fetchWithJar(`${baseUrl}${spec.route}`, jar, {
        redirect: 'manual',
      });
      assert.equal(
        pageRes.status,
        200,
        `Trang mặc định ${spec.route} của ${account.role} phải trả 200`
      );
      const pageHtml = await pageRes.text();

      assert.ok(
        pageHtml.includes(account.fullName),
        `Header phải hiển thị tên thật "${account.fullName}" cho ${account.role}`
      );
      assert.ok(
        pageHtml.includes(spec.roleLabel),
        `Shell phải hiển thị vai trò "${spec.roleLabel}"`
      );

      for (const expectedHref of spec.mustContainHref) {
        assert.ok(
          pageHtml.includes(expectedHref),
          `Sidebar của ${account.role} thiếu ${expectedHref}`
        );
      }
      for (const forbiddenHref of spec.mustNotContainHref) {
        assert.equal(
          pageHtml.includes(forbiddenHref),
          false,
          `Sidebar của ${account.role} không được chứa ${forbiddenHref}`
        );
      }

      // Trang /forbidden hiển thị đúng nút về trang làm việc mặc định của vai trò
      const forbiddenPageRes = await fetchWithJar(`${baseUrl}/forbidden`, jar, {
        redirect: 'manual',
      });
      assert.equal(forbiddenPageRes.status, 200);
      const forbiddenHtml = await forbiddenPageRes.text();
      assert.ok(forbiddenHtml.includes(account.fullName));
      assert.ok(
        forbiddenHtml.includes(`href="${spec.route}"`),
        `/forbidden của ${account.role} phải dẫn về ${spec.route}`
      );

      await fetchWithJar(`${baseUrl}/api/auth/logout`, jar, { method: 'POST' });
    }

    console.log(
      '[GL-33 Live] Toàn bộ kiểm thử SSR dashboard shell, Sidebar/Header theo vai trò thật, /forbidden và trang chủ ĐẠT.'
    );
  } finally {
    if (spawnedServer) {
      await spawnedServer.stop();
    }
  }
}

main().catch((err) => {
  console.error('[GL-33 Live] Lỗi:', err);
  process.exitCode = 1;
});
