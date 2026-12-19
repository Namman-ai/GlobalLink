import './register-alias.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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
      '[GL-49 Live] Bỏ qua vì thiếu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY hoặc SUPABASE_SERVICE_ROLE_KEY.'
    );
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const anon = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    countSessionMessages,
    createChatSessionStore,
    purgeExpiredChatSessions,
  } = await import('../src/app/api/chat/_chatbot/session.ts');
  const { handleChatPost } = await import(
    '../src/app/api/chat/_chatbot/handler.ts'
  );
  const { loadPublicContext } = await import(
    '../src/app/api/chat/_chatbot/context.ts'
  );

  const createdSessionIds = [];
  let createdAuthUserId = null;

  try {
    // 1. Bảo mật RLS & RPC: anon và authenticated bị chặn đọc/ghi bảng & gọi RPC dọn phiên
    const anonSessions = await anon.from('chat_sessions').select('id').limit(1);
    assert.ok(anonSessions.error, 'anon không được đọc chat_sessions');
    const anonMessages = await anon.from('chat_messages').select('id').limit(1);
    assert.ok(anonMessages.error, 'anon không được đọc chat_messages');
    const anonPurge = await anon.rpc('purge_expired_chat_sessions');
    assert.ok(anonPurge.error, 'anon không được gọi purge_expired_chat_sessions');

    const stamp = Date.now();
    const email = `gl49-auth-${stamp}@example.com`;
    const password = `Gl49!Pass${stamp}`;
    const { data: userData, error: userErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    assert.ifError(userErr);
    createdAuthUserId = userData.user.id;

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signInRes = await authClient.auth.signInWithPassword({ email, password });
    assert.ifError(signInRes.error);

    const authSessions = await authClient.from('chat_sessions').select('id');
    assert.equal(
      (authSessions.data ?? []).length,
      0,
      'authenticated không được đọc chat_sessions'
    );
    const authPurge = await authClient.rpc('purge_expired_chat_sessions');
    assert.ok(
      authPurge.error,
      'authenticated không được gọi purge_expired_chat_sessions'
    );
    console.log('[GL-49 Live] Phần 1 (RLS & khóa RPC purge_expired_chat_sessions) ĐẠT.');

    // 2. Lưu hội thoại nhiều lượt & giữ nguyên expires_at cố định 30 ngày
    const sessionStore = createChatSessionStore({ client: admin });
    const sessionId = crypto.randomUUID();
    createdSessionIds.push(sessionId);

    const turn1Res = await handleChatPost(
      new Request('http://localhost/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'Học phí khóa IELTS Foundation 5.0+ là bao nhiêu?',
          sessionId,
        }),
      }),
      {
        apiKey: 'fake-key-for-live-session-test',
        sessionStore,
        loadContext: (msg) => loadPublicContext(msg, anon),
        invokeGemini: async () => ({
          status: 'answered',
          answer: 'Khóa IELTS Foundation 5.0+ có học phí 6.000.000 đồng.',
        }),
      }
    );
    assert.equal(turn1Res.status, 200);

    const { data: sessionRow1, error: sErr1 } = await admin
      .from('chat_sessions')
      .select('id, created_at, expires_at')
      .eq('id', sessionId)
      .single();
    assert.ifError(sErr1);
    const ttlDiffMs =
      Date.parse(sessionRow1.expires_at) - Date.parse(sessionRow1.created_at);
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    assert.ok(
      Math.abs(ttlDiffMs - thirtyDaysMs) < 5_000,
      `expires_at phải cách created_at 30 ngày, thực tế ${ttlDiffMs}ms`
    );

    const capturedPrompts = [];
    const turn2Res = await handleChatPost(
      new Request('http://localhost/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'Khóa đó học trong bao lâu?',
          sessionId,
          recentHistory: [],
        }),
      }),
      {
        apiKey: 'fake-key-for-live-session-test',
        sessionStore,
        loadContext: (msg) => loadPublicContext(msg, anon),
        invokeGemini: async (prompt) => {
          capturedPrompts.push(prompt);
          return {
            status: 'answered',
            answer: 'Khóa IELTS Foundation 5.0+ kéo dài 12 tuần.',
          };
        },
      }
    );
    assert.equal(turn2Res.status, 200);
    assert.match(
      capturedPrompts[0],
      /Học phí khóa IELTS Foundation 5\.0\+ là bao nhiêu\?/
    );

    const { data: sessionRow2 } = await admin
      .from('chat_sessions')
      .select('expires_at')
      .eq('id', sessionId)
      .single();
    assert.equal(
      sessionRow2.expires_at,
      sessionRow1.expires_at,
      'Không được trượt expires_at ở các lượt tiếp theo (BR18)'
    );

    const metrics = await countSessionMessages(sessionId, { client: admin });
    assert.equal(metrics.totalUserMessages, 2);
    assert.equal(metrics.messagesInLastMinute, 2);
    console.log('[GL-49 Live] Phần 2 (lưu nhiều lượt, đọc lịch sử DB & countSessionMessages) ĐẠT.');

    // 3. Xoay phiên hết hạn tức thì (không dùng lịch sử cũ)
    const expiredRotateId = crypto.randomUUID();
    createdSessionIds.push(expiredRotateId);
    const pastCreated = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString();
    const pastExpires = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const { error: insertOldErr } = await admin.from('chat_sessions').insert({
      id: expiredRotateId,
      created_at: pastCreated,
      expires_at: pastExpires,
    });
    assert.ifError(insertOldErr);
    const { error: insertOldMsgErr } = await admin.from('chat_messages').insert({
      session_id: expiredRotateId,
      sender: 'user',
      content: 'Tin nhắn cũ cần bị xóa',
      outcome: null,
    });
    assert.ifError(insertOldMsgErr);

    let rotatedPrompt = '';
    const rotateRes = await handleChatPost(
      new Request('http://localhost/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'Xin chào trở lại',
          sessionId: expiredRotateId,
          recentHistory: [{ sender: 'user', content: 'OLD_STALE_CLIENT_MSG' }],
        }),
      }),
      {
        apiKey: 'fake-key-for-live-session-test',
        sessionStore,
        loadContext: (msg) => loadPublicContext(msg, anon),
        invokeGemini: async (prompt) => {
          rotatedPrompt = prompt;
          return {
            status: 'answered',
            answer: 'Xin chào bạn!',
          };
        },
      }
    );
    assert.equal(rotateRes.status, 200);
    const rotateBody = await rotateRes.json();
    assert.notEqual(rotateBody.sessionId, expiredRotateId);
    createdSessionIds.push(rotateBody.sessionId);
    assert.doesNotMatch(rotatedPrompt, /OLD_STALE_CLIENT_MSG/);
    assert.doesNotMatch(rotatedPrompt, /Tin nhắn cũ cần bị xóa/);

    const { data: goneOld } = await admin
      .from('chat_sessions')
      .select('id')
      .eq('id', expiredRotateId)
      .maybeSingle();
    assert.equal(goneOld, null, 'Phiên quá hạn phải bị xóa khi khách quay lại');
    console.log('[GL-49 Live] Phần 3 (xoay phiên quá hạn & cascade tin nhắn) ĐẠT.');

    // 4. CB03: purgeExpiredChatSessions xóa phiên quá hạn + cascade tin nhắn, giữ phiên còn hạn
    const expiredBatchId = crypto.randomUUID();
    createdSessionIds.push(expiredBatchId);
    const { error: insertExpiredErr } = await admin.from('chat_sessions').insert({
      id: expiredBatchId,
      created_at: pastCreated,
      expires_at: pastExpires,
    });
    assert.ifError(insertExpiredErr);
    const { error: insertExpiredMsgErr } = await admin.from('chat_messages').insert({
      session_id: expiredBatchId,
      sender: 'user',
      content: 'Tin nhắn quá hạn CB03',
      outcome: null,
    });
    assert.ifError(insertExpiredMsgErr);

    const purgedCount = await purgeExpiredChatSessions({ client: admin });
    assert.ok(purgedCount >= 1, 'Phải xóa ít nhất 1 phiên hết hạn');

    const { data: expiredMsgsAfter } = await admin
      .from('chat_messages')
      .select('id')
      .eq('session_id', expiredBatchId);
    assert.equal(
      (expiredMsgsAfter ?? []).length,
      0,
      'Tin nhắn thuộc phiên hết hạn phải bị xóa theo ON DELETE CASCADE'
    );

    const { data: activeStillThere } = await admin
      .from('chat_sessions')
      .select('id')
      .eq('id', sessionId)
      .maybeSingle();
    assert.ok(activeStillThere, 'Phiên còn hạn không được bị xóa');
    console.log('[GL-49 Live] Phần 4 (CB03 purge_expired_chat_sessions & cascade) ĐẠT.');
  } finally {
    if (createdSessionIds.length > 0) {
      await admin.from('chat_sessions').delete().in('id', createdSessionIds);
    }
    if (createdAuthUserId) {
      await admin.auth.admin.deleteUser(createdAuthUserId);
    }
  }
}

main().catch((err) => {
  console.error('[GL-49 Live] Lỗi:', err);
  process.exitCode = 1;
});
