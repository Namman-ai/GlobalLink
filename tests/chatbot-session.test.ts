import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildRegistrationGuide,
  CHATBOT_CONFIG,
  CHATBOT_FALLBACK_MESSAGE,
} from '@/app/api/chat/_chatbot/config';
import { ChatbotContextError } from '@/app/api/chat/_chatbot/context';
import { handleChatPost } from '@/app/api/chat/_chatbot/handler';
import {
  CHAT_SESSION_SERVICE_STATUS,
  CHAT_SESSION_TTL_DAYS,
  CHAT_SESSION_TTL_MS,
  ChatSessionError,
  computeSessionExpiresAt,
  countSessionMessages,
  createChatSessionStore,
  getRecentHistory,
  isSessionExpired,
  maybePurgeExpiredChatSessions,
  purgeExpiredChatSessions,
  resetOpportunisticPurgeCooldownForTest,
  resolveOrCreateSession,
  sanitizeStoredMessageContent,
  saveTurn,
  type ChatSessionStore,
} from '@/app/api/chat/_chatbot/session';
import { handleChatCleanupRequest } from '@/app/api/cron/chat-cleanup/_handler';
import type { ChatOutcome, ChatSender } from '@/types/database';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

interface MockSessionRow {
  id: string;
  created_at: string;
  expires_at: string;
}

interface MockMessageRow {
  id: number;
  session_id: string;
  sender: ChatSender;
  content: string;
  outcome: ChatOutcome | null;
  created_at: string;
}

function createInMemoryChatDb(options?: {
  rpcMode?: 'ok' | 'pgrst202' | 'error';
  failSessionSelect?: boolean;
  failNextSessionInsertCode?: string;
  onDuplicateRace?: (id: string, sessions: MockSessionRow[]) => void;
}) {
  const sessions: MockSessionRow[] = [];
  const messages: MockMessageRow[] = [];
  const accessedTables: string[] = [];
  let nextMessageId = 1;
  let nextUuidSeq = 1;
  let failInsertCodeOnce = options?.failNextSessionInsertCode ?? null;

  function generateUuid(): string {
    const suffix = String(nextUuidSeq++).padStart(12, '0');
    return `90000000-0000-4000-8000-${suffix}`;
  }

  function cascadeDeleteExpired(referenceIso: string): number {
    const refMs = Date.parse(referenceIso);
    const keepIds = new Set<string>();
    let deleted = 0;
    for (let i = sessions.length - 1; i >= 0; i -= 1) {
      const s = sessions[i]!;
      if (Date.parse(s.expires_at) <= refMs) {
        sessions.splice(i, 1);
        deleted += 1;
      } else {
        keepIds.add(s.id);
      }
    }
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (!keepIds.has(messages[i]!.session_id)) {
        messages.splice(i, 1);
      }
    }
    return deleted;
  }

  const client = {
    async rpc(fnName: string, args: { p_reference_time?: string }) {
      assert.equal(fnName, 'purge_expired_chat_sessions');
      const mode = options?.rpcMode ?? 'ok';
      if (mode === 'pgrst202') {
        return { data: null, error: { code: 'PGRST202', message: 'not found' } };
      }
      if (mode === 'error') {
        return { data: null, error: { code: '42501', message: 'denied' } };
      }
      const deleted = cascadeDeleteExpired(
        args.p_reference_time ?? new Date().toISOString()
      );
      return { data: deleted, error: null };
    },
    from(table: string) {
      accessedTables.push(table);
      let action: 'select' | 'insert' | 'delete' = 'select';
      let selectOptions: { count?: 'exact'; head?: boolean } | undefined;
      let insertPayload: unknown = null;
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const orders: Array<{ column: string; ascending: boolean }> = [];
      let limitValue: number | null = null;

      function applyFilters<T extends object>(rows: T[]): T[] {
        return rows.filter((row) =>
          filters.every((fn) => fn(row as unknown as Record<string, unknown>))
        );
      }

      function execute() {
        if (table === 'chat_sessions') {
          if (action === 'select') {
            if (options?.failSessionSelect) {
              return { data: null, error: { message: 'db down' }, count: null };
            }
            const matched = applyFilters(sessions).map((row) => ({ ...row }));
            return { data: matched, error: null, count: matched.length };
          }
          if (action === 'insert') {
            const payload = insertPayload as {
              id?: string;
              created_at: string;
              expires_at: string;
            };
            if (failInsertCodeOnce) {
              const code = failInsertCodeOnce;
              failInsertCodeOnce = null;
              if (code === '23505' && payload.id && options?.onDuplicateRace) {
                options.onDuplicateRace(payload.id, sessions);
              }
              return { data: null, error: { code, message: 'insert error' } };
            }
            const id = payload.id ?? generateUuid();
            if (sessions.some((s) => s.id === id)) {
              return { data: null, error: { code: '23505', message: 'duplicate' } };
            }
            const row: MockSessionRow = {
              id,
              created_at: payload.created_at,
              expires_at: payload.expires_at,
            };
            sessions.push(row);
            return { data: [{ ...row }], error: null };
          }
          if (action === 'delete') {
            const deleted: MockSessionRow[] = [];
            for (let i = sessions.length - 1; i >= 0; i -= 1) {
              const row = sessions[i]!;
              if (
                filters.every((fn) =>
                  fn(row as unknown as Record<string, unknown>)
                )
              ) {
                sessions.splice(i, 1);
                deleted.push({ ...row });
              }
            }
            const validSessionIds = new Set(sessions.map((s) => s.id));
            for (let i = messages.length - 1; i >= 0; i -= 1) {
              if (!validSessionIds.has(messages[i]!.session_id)) {
                messages.splice(i, 1);
              }
            }
            return { data: deleted, error: null };
          }
        }

        if (table === 'chat_messages') {
          if (action === 'select') {
            const matched = applyFilters(messages);
            if (selectOptions?.head && selectOptions?.count === 'exact') {
              return { data: null, error: null, count: matched.length };
            }
            const sorted = [...matched].sort((a, b) => {
              for (const ord of orders) {
                const av = a[ord.column as keyof MockMessageRow];
                const bv = b[ord.column as keyof MockMessageRow];
                let cmp = 0;
                if (typeof av === 'number' && typeof bv === 'number') {
                  cmp = av - bv;
                } else {
                  cmp = String(av ?? '').localeCompare(String(bv ?? ''));
                }
                if (cmp !== 0) {
                  return ord.ascending ? cmp : -cmp;
                }
              }
              return 0;
            });
            const sliced =
              limitValue === null ? sorted : sorted.slice(0, limitValue);
            return {
              data: sliced.map((r) => ({ ...r })),
              error: null,
              count: matched.length,
            };
          }
          if (action === 'insert') {
            const rowsToInsert = Array.isArray(insertPayload)
              ? (insertPayload as Array<Omit<MockMessageRow, 'id'>>)
              : [insertPayload as Omit<MockMessageRow, 'id'>];
            const inserted: MockMessageRow[] = [];
            for (const row of rowsToInsert) {
              if (!sessions.some((s) => s.id === row.session_id)) {
                return {
                  data: null,
                  error: { code: '23503', message: 'fk violation' },
                };
              }
              const created: MockMessageRow = {
                id: nextMessageId++,
                ...row,
              };
              messages.push(created);
              inserted.push({ ...created });
            }
            return { data: inserted, error: null };
          }
        }

        return {
          data: null,
          error: { message: `Unexpected table access: ${table}` },
          count: null,
        };
      }

      const builder = {
        select(
          _columns?: string,
          opts?: { count?: 'exact'; head?: boolean }
        ) {
          if (action === 'select') {
            selectOptions = opts;
          }
          return builder;
        },
        insert(payload: unknown) {
          action = 'insert';
          insertPayload = payload;
          return builder;
        },
        delete() {
          action = 'delete';
          return builder;
        },
        eq(column: string, value: unknown) {
          filters.push((row) => row[column] === value);
          return builder;
        },
        gte(column: string, value: string) {
          const boundMs = Date.parse(value);
          filters.push((row) => Date.parse(String(row[column])) >= boundMs);
          return builder;
        },
        lte(column: string, value: string) {
          const boundMs = Date.parse(value);
          filters.push((row) => Date.parse(String(row[column])) <= boundMs);
          return builder;
        },
        order(column: string, opts?: { ascending?: boolean }) {
          orders.push({ column, ascending: opts?.ascending !== false });
          return builder;
        },
        limit(n: number) {
          limitValue = n;
          return builder;
        },
        async maybeSingle() {
          const res = execute();
          if (res.error) return { data: null, error: res.error };
          const list = (res.data ?? []) as Array<Record<string, unknown>>;
          return { data: list[0] ?? null, error: null };
        },
        async single() {
          const res = execute();
          if (res.error) return { data: null, error: res.error };
          const list = (res.data ?? []) as Array<Record<string, unknown>>;
          if (!list[0]) {
            return { data: null, error: { message: 'not found' } };
          }
          return { data: list[0], error: null };
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?:
            | ((value: ReturnType<typeof execute>) => TResult1 | PromiseLike<TResult1>)
            | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return Promise.resolve(execute()).then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
  };

  return {
    client: client as unknown as SupabaseClient,
    sessions,
    messages,
    accessedTables,
  };
}

function makeMockPublicContext() {
  return {
    intent: 'tuition' as const,
    courses: [
      {
        id: 'c-ielts',
        code: 'IELTS-FND',
        name: 'IELTS Foundation 5.0+',
        program_name: 'Luyện thi IELTS',
        level: 'Intermediate',
        duration_weeks: 12,
        description: null,
        list_price: 6_000_000,
      },
    ],
    openClasses: [],
    registrationGuide: buildRegistrationGuide(),
    loadedSources: { courses: true, openClasses: false },
  };
}

test('session helpers: computeSessionExpiresAt, isSessionExpired và sanitizeStoredMessageContent', () => {
  assert.equal(CHAT_SESSION_SERVICE_STATUS, 'ready');
  assert.equal(CHAT_SESSION_TTL_DAYS, 30);

  const now = new Date('2026-12-19T03:00:00.000Z');
  const expiresAt = computeSessionExpiresAt(now);
  assert.equal(Date.parse(expiresAt) - now.getTime(), CHAT_SESSION_TTL_MS);

  assert.equal(isSessionExpired('2026-12-19T02:59:59.999Z', now), true);
  assert.equal(isSessionExpired('2026-12-19T03:00:00.000Z', now), true);
  assert.equal(isSessionExpired('2026-12-19T03:00:00.001Z', now), false);
  assert.equal(isSessionExpired('not-a-date', now), true);

  assert.equal(sanitizeStoredMessageContent('   ', 100), '');
  assert.equal(sanitizeStoredMessageContent('  xin chào  ', 100), 'xin chào');
  assert.equal(sanitizeStoredMessageContent('abcdef', 3), 'abc');
});

test('resolveOrCreateSession: tạo mới, tái sử dụng không trượt hạn, xoay vòng khi hết hạn và xử lý 23505', async () => {
  const baseNow = new Date('2026-12-19T03:00:00.000Z');
  const db = createInMemoryChatDb();

  // 1. sessionId = null -> tạo UUID mới với hạn đúng 30 ngày
  const createdNull = await resolveOrCreateSession(null, {
    client: db.client,
    now: baseNow,
  });
  assert.equal(createdNull.created, true);
  assert.equal(createdNull.rotated, false);
  assert.equal(
    Date.parse(createdNull.expiresAt) - baseNow.getTime(),
    CHAT_SESSION_TTL_MS
  );

  // 2. Client cung cấp UUID mới -> giữ nguyên UUID
  const clientId = '11111111-1111-4111-8111-111111111111';
  const createdClient = await resolveOrCreateSession(clientId, {
    client: db.client,
    now: baseNow,
  });
  assert.equal(createdClient.sessionId, clientId);
  assert.equal(createdClient.created, true);
  assert.equal(createdClient.rotated, false);

  // 3. Gọi lại sau 5 ngày -> tái sử dụng phiên và KHÔNG trượt expires_at (BR18)
  const fiveDaysLater = new Date(baseNow.getTime() + 5 * 24 * 60 * 60 * 1000);
  const reused = await resolveOrCreateSession(clientId, {
    client: db.client,
    now: fiveDaysLater,
  });
  assert.equal(reused.sessionId, clientId);
  assert.equal(reused.created, false);
  assert.equal(reused.rotated, false);
  assert.equal(reused.expiresAt, createdClient.expiresAt);

  // Thêm tin nhắn vào phiên để kiểm chứng ON DELETE CASCADE khi hết hạn
  await saveTurn(
    {
      sessionId: clientId,
      userContent: 'Học phí IELTS bao nhiêu?',
      botContent: 'Học phí là 6.000.000 đồng.',
      outcome: 'answered',
    },
    { client: db.client, now: fiveDaysLater }
  );
  assert.equal(db.messages.length, 2);

  // 4. Đúng 30 ngày -> phiên hết hạn bị xóa kèm tin nhắn và xoay sang UUID mới
  const expiredAt = new Date(Date.parse(createdClient.expiresAt));
  const rotated = await resolveOrCreateSession(clientId, {
    client: db.client,
    now: expiredAt,
  });
  assert.equal(rotated.created, true);
  assert.equal(rotated.rotated, true);
  assert.notEqual(rotated.sessionId, clientId);
  assert.equal(
    db.sessions.some((s) => s.id === clientId),
    false
  );
  assert.equal(
    db.messages.some((m) => m.session_id === clientId),
    false
  );

  // 5. UUID sai -> ném ChatSessionError INVALID_SESSION_ID
  await assert.rejects(
    () => resolveOrCreateSession('bad-id', { client: db.client, now: baseNow }),
    (err: unknown) =>
      err instanceof ChatSessionError && err.code === 'INVALID_SESSION_ID'
  );

  // 6. Cạnh tranh chèn trùng UUID (23505) -> đọc lại phiên vừa tạo
  const raceId = '22222222-2222-4222-8222-222222222222';
  const raceDb = createInMemoryChatDb({
    failNextSessionInsertCode: '23505',
    onDuplicateRace: (id, sessions) => {
      sessions.push({
        id,
        created_at: baseNow.toISOString(),
        expires_at: computeSessionExpiresAt(baseNow),
      });
    },
  });
  const raced = await resolveOrCreateSession(raceId, {
    client: raceDb.client,
    now: baseNow,
  });
  assert.equal(raced.sessionId, raceId);
  assert.equal(raced.created, false);
  assert.equal(raced.rotated, false);
});

test('saveTurn, getRecentHistory & countSessionMessages: thứ tự, lọc fallback_error, giới hạn lượt và đếm tần suất', async () => {
  const baseNow = new Date('2026-12-19T03:00:00.000Z');
  const db = createInMemoryChatDb();
  const session = await resolveOrCreateSession(null, {
    client: db.client,
    now: baseNow,
  });

  // 6 lượt hỏi-đáp cách nhau 15 giây (lượt 2 là fallback_error)
  const outcomes: ChatOutcome[] = [
    'answered',
    'fallback_error',
    'no_data',
    'out_of_scope',
    'refused',
    'answered',
  ];
  for (let i = 0; i < outcomes.length; i += 1) {
    const turnTime = new Date(baseNow.getTime() + i * 15_000);
    await saveTurn(
      {
        sessionId: session.sessionId,
        userContent: `Câu hỏi ${i + 1}`,
        botContent: `Phản hồi ${i + 1}`,
        outcome: outcomes[i]!,
      },
      { client: db.client, now: turnTime }
    );
  }

  assert.equal(db.messages.length, 12);
  // Kiểm tra tin user có outcome = null, tin bot có outcome chuẩn và created_at sau user
  assert.equal(db.messages[0]?.sender, 'user');
  assert.equal(db.messages[0]?.outcome, null);
  assert.equal(db.messages[1]?.sender, 'bot');
  assert.equal(db.messages[1]?.outcome, 'answered');
  assert.ok(
    Date.parse(db.messages[1]!.created_at) >
      Date.parse(db.messages[0]!.created_at)
  );

  // getRecentHistory: tối đa 4 lượt (8 mục), loại bot fallback_error
  const history = await getRecentHistory(session.sessionId, {
    client: db.client,
    now: new Date(baseNow.getTime() + 80_000),
    maxTurns: CHATBOT_CONFIG.recentHistoryTurns,
  });
  assert.equal(history.length, 8);
  assert.equal(
    history.some((m) => m.sender === 'bot' && m.content === 'Phản hồi 2'),
    false
  );
  assert.equal(history.at(-2)?.content, 'Câu hỏi 6');
  assert.equal(history.at(-1)?.content, 'Phản hồi 6');

  // Phiên quá hạn -> trả []
  const expiredHistory = await getRecentHistory(session.sessionId, {
    client: db.client,
    now: new Date(Date.parse(session.expiresAt)),
  });
  assert.deepEqual(expiredHistory, []);

  // countSessionMessages (sẵn sàng cho GL-48)
  const metrics = await countSessionMessages(session.sessionId, {
    client: db.client,
    now: new Date(baseNow.getTime() + 75_000),
    windowMs: 60_000,
  });
  assert.equal(metrics.totalUserMessages, 6);
  // Mốc >= baseNow + 15_000 gồm lượt 2, 3, 4, 5, 6 (5 tin user)
  assert.equal(metrics.messagesInLastMinute, 5);

  // Nội dung rỗng -> từ chối ghi
  await assert.rejects(
    () =>
      saveTurn(
        {
          sessionId: session.sessionId,
          userContent: '   ',
          botContent: 'ok',
          outcome: 'answered',
        },
        { client: db.client, now: baseNow }
      ),
    (err: unknown) => err instanceof ChatSessionError && err.code === 'WRITE_ERROR'
  );
});

test('purgeExpiredChatSessions & maybePurgeExpiredChatSessions: RPC, fallback PGRST202 và cooldown', async () => {
  resetOpportunisticPurgeCooldownForTest();
  const now = new Date('2026-12-19T03:00:00.000Z');

  // 1. Nhánh RPC bình thường
  const rpcDb = createInMemoryChatDb({ rpcMode: 'ok' });
  rpcDb.sessions.push(
    {
      id: '33333333-3333-4333-8333-333333333331',
      created_at: '2026-11-18T03:00:00.000Z',
      expires_at: '2026-12-18T03:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333332',
      created_at: '2026-12-10T03:00:00.000Z',
      expires_at: '2027-01-09T03:00:00.000Z',
    }
  );
  rpcDb.messages.push(
    {
      id: 1,
      session_id: '33333333-3333-4333-8333-333333333331',
      sender: 'user',
      content: 'Tin hết hạn',
      outcome: null,
      created_at: '2026-11-18T03:01:00.000Z',
    },
    {
      id: 2,
      session_id: '33333333-3333-4333-8333-333333333332',
      sender: 'user',
      content: 'Tin còn hạn',
      outcome: null,
      created_at: '2026-12-10T03:01:00.000Z',
    }
  );

  const deletedRpc = await purgeExpiredChatSessions({
    client: rpcDb.client,
    now,
  });
  assert.equal(deletedRpc, 1);
  assert.equal(rpcDb.sessions.length, 1);
  assert.equal(rpcDb.sessions[0]?.id, '33333333-3333-4333-8333-333333333332');
  assert.equal(rpcDb.messages.length, 1);
  assert.equal(rpcDb.messages[0]?.content, 'Tin còn hạn');

  // 2. Nhánh fallback khi PostgREST trả PGRST202
  const fallbackDb = createInMemoryChatDb({ rpcMode: 'pgrst202' });
  fallbackDb.sessions.push({
    id: '44444444-4444-4444-8444-444444444441',
    created_at: '2026-11-10T03:00:00.000Z',
    expires_at: '2026-12-10T03:00:00.000Z',
  });
  const deletedFallback = await purgeExpiredChatSessions({
    client: fallbackDb.client,
    now,
  });
  assert.equal(deletedFallback, 1);
  assert.equal(fallbackDb.sessions.length, 0);

  // 3. Cooldown opportunistic purge
  resetOpportunisticPurgeCooldownForTest();
  const firstRun = await maybePurgeExpiredChatSessions({
    client: rpcDb.client,
    now,
    minIntervalMs: 60_000,
  });
  assert.equal(firstRun, 0);
  const secondRun = await maybePurgeExpiredChatSessions({
    client: rpcDb.client,
    now: new Date(now.getTime() + 10_000),
    minIntervalMs: 60_000,
  });
  assert.equal(secondRun, null);
  const thirdRun = await maybePurgeExpiredChatSessions({
    client: rpcDb.client,
    now: new Date(now.getTime() + 61_000),
    minIntervalMs: 60_000,
  });
  assert.equal(thirdRun, 0);
});

test('handleChatPost + sessionStore: lưu nhiều lượt, nạp lịch sử DB, xoay phiên hết hạn & hạ cấp khi lỗi DB', async () => {
  let currentNow = new Date('2026-12-19T03:00:00.000Z');
  const db = createInMemoryChatDb();
  const sessionStore = createChatSessionStore({
    client: db.client,
    now: () => currentNow,
  });
  const capturedPrompts: string[] = [];
  const clientSessionId = '55555555-5555-4555-8555-555555555555';

  // Lượt 1: tạo phiên mới & lưu cặp user/bot
  const turn1Res = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        message: 'Học phí khóa IELTS Foundation 5.0+ là bao nhiêu?',
        sessionId: clientSessionId,
        recentHistory: [],
      }),
    }),
    {
      apiKey: 'fake-key',
      sessionStore,
      loadContext: async () => makeMockPublicContext(),
      invokeGemini: async (prompt) => {
        capturedPrompts.push(prompt);
        return {
          status: 'answered',
          answer: 'Khóa IELTS Foundation 5.0+ có học phí 6.000.000 đồng.',
        };
      },
    }
  );
  assert.equal(turn1Res.status, 200);
  const turn1Body = (await turn1Res.json()) as { sessionId: string; outcome: string };
  assert.equal(turn1Body.sessionId, clientSessionId);
  assert.equal(turn1Body.outcome, 'answered');
  assert.equal(db.messages.length, 2);
  const initialExpiresAt = db.sessions[0]!.expires_at;

  // Lượt 2: không gửi recentHistory từ client — server tự đọc từ DB & không trượt expires_at
  currentNow = new Date(currentNow.getTime() + 60_000);
  const turn2Res = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        message: 'Cảm ơn, khóa đó học mấy tuần?',
        sessionId: clientSessionId,
        recentHistory: [],
      }),
    }),
    {
      apiKey: 'fake-key',
      sessionStore,
      loadContext: async () => makeMockPublicContext(),
      invokeGemini: async (prompt) => {
        capturedPrompts.push(prompt);
        return {
          status: 'answered',
          answer: 'Khóa IELTS Foundation 5.0+ có thời lượng 12 tuần.',
        };
      },
    }
  );
  assert.equal(turn2Res.status, 200);
  assert.match(
    capturedPrompts[1]!,
    /Khách: Học phí khóa IELTS Foundation 5\.0\+ là bao nhiêu\?/
  );
  assert.equal(db.messages.length, 4);
  assert.equal(db.sessions[0]!.expires_at, initialExpiresAt);

  // Lượt 3: lỗi context DB -> vẫn lưu lượt fallback_error
  currentNow = new Date(currentNow.getTime() + 60_000);
  const fallbackRes = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        message: 'Còn lớp nào mở không?',
        sessionId: clientSessionId,
      }),
    }),
    {
      apiKey: 'fake-key',
      sessionStore,
      loadContext: async () => {
        throw new ChatbotContextError('QUERY_ERROR', 'DB down');
      },
    }
  );
  assert.equal(fallbackRes.status, 200);
  const fallbackBody = (await fallbackRes.json()) as {
    reply: string;
    outcome: string;
    sessionId: string;
  };
  assert.equal(fallbackBody.reply, CHATBOT_FALLBACK_MESSAGE);
  assert.equal(fallbackBody.outcome, 'fallback_error');
  assert.equal(fallbackBody.sessionId, clientSessionId);
  assert.equal(db.messages.length, 6);
  assert.equal(db.messages.at(-1)?.outcome, 'fallback_error');

  // Lượt 4: sau 30 ngày -> xoay phiên mới & KHÔNG mang lịch sử cũ của client vào prompt
  currentNow = new Date(Date.parse(initialExpiresAt));
  const rotatedRes = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        message: 'Xin chào lại',
        sessionId: clientSessionId,
        recentHistory: [
          { sender: 'user', content: 'LỊCH SỬ CŨ ĐÃ HẾT HẠN' },
        ],
      }),
    }),
    {
      apiKey: 'fake-key',
      sessionStore,
      loadContext: async () => makeMockPublicContext(),
      invokeGemini: async (prompt) => {
        capturedPrompts.push(prompt);
        return {
          status: 'answered',
          answer: 'Xin chào bạn!',
        };
      },
    }
  );
  assert.equal(rotatedRes.status, 200);
  const rotatedBody = (await rotatedRes.json()) as { sessionId: string };
  assert.notEqual(rotatedBody.sessionId, clientSessionId);
  assert.doesNotMatch(capturedPrompts.at(-1)!, /LỊCH SỬ CŨ ĐÃ HẠN/);
  assert.match(
    capturedPrompts.at(-1)!,
    /\(Chưa có lịch sử hội thoại trước đó\)/
  );

  // Lượt 5: lỗi DB phiên -> vẫn trả lời bình thường cho khách (NFR06)
  const brokenStore: ChatSessionStore = {
    resolveOrCreateSession: async () => {
      throw new ChatSessionError('QUERY_ERROR', 'down');
    },
    getRecentHistory: async () => [],
    saveTurn: async () => {
      throw new ChatSessionError('WRITE_ERROR', 'down');
    },
    countSessionMessages: async () => ({
      messagesInLastMinute: 0,
      totalUserMessages: 0,
    }),
    purgeExpiredSessions: async () => 0,
  };
  const resilientRes = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        message: 'Học phí IELTS?',
        sessionId: rotatedBody.sessionId,
      }),
    }),
    {
      apiKey: 'fake-key',
      sessionStore: brokenStore,
      loadContext: async () => makeMockPublicContext(),
      invokeGemini: async () => ({
        status: 'answered',
        answer: 'Khóa IELTS Foundation 5.0+ có học phí 6.000.000 đồng.',
      }),
    }
  );
  assert.equal(resilientRes.status, 200);
  const resilientBody = (await resilientRes.json()) as {
    outcome: string;
    sessionId: string;
  };
  assert.equal(resilientBody.outcome, 'answered');
  assert.equal(resilientBody.sessionId, rotatedBody.sessionId);
});

test('cron chat-cleanup: xác thực CRON_SECRET (503/401/200) và header no-store', async () => {
  const fixedNow = new Date('2026-12-19T19:00:00.000Z');

  // Thiếu CRON_SECRET -> 503
  const missingSecretRes = await handleChatCleanupRequest(
    new Request('http://localhost/api/cron/chat-cleanup', { method: 'GET' }),
    { cronSecret: '', purgeExpiredSessions: async () => 3, now: () => fixedNow }
  );
  assert.equal(missingSecretRes.status, 503);
  assert.equal(missingSecretRes.headers.get('cache-control'), 'no-store');

  // Thiếu header Authorization -> 401
  const noAuthRes = await handleChatCleanupRequest(
    new Request('http://localhost/api/cron/chat-cleanup', { method: 'GET' }),
    {
      cronSecret: 'super-secret-cron-token',
      purgeExpiredSessions: async () => 3,
      now: () => fixedNow,
    }
  );
  assert.equal(noAuthRes.status, 401);

  // Sai Bearer token -> 401
  const badAuthRes = await handleChatCleanupRequest(
    new Request('http://localhost/api/cron/chat-cleanup', {
      method: 'POST',
      headers: { authorization: 'Bearer wrong-token' },
    }),
    {
      cronSecret: 'super-secret-cron-token',
      purgeExpiredSessions: async () => 3,
      now: () => fixedNow,
    }
  );
  assert.equal(badAuthRes.status, 401);

  // Hợp lệ -> 200 kèm số phiên đã xóa
  const okRes = await handleChatCleanupRequest(
    new Request('http://localhost/api/cron/chat-cleanup', {
      method: 'GET',
      headers: { authorization: 'Bearer super-secret-cron-token' },
    }),
    {
      cronSecret: 'super-secret-cron-token',
      purgeExpiredSessions: async () => 7,
      now: () => fixedNow,
    }
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('cache-control'), 'no-store');
  const okBody = (await okRes.json()) as {
    data: { deletedSessions: number; purgedAt: string };
  };
  assert.deepEqual(okBody.data, {
    deletedSessions: 7,
    purgedAt: fixedNow.toISOString(),
  });
});

test('GL-49 hợp đồng tĩnh: ranh giới createAdminClient toàn repo, migration, cron route và cấu hình', () => {
  const sessionSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/chat/_chatbot/session.ts'),
    'utf8'
  );
  assert.doesNotMatch(sessionSource, /TODO: Triển khai/);
  assert.match(sessionSource, /from\s+['"]@\/lib\/supabase\/admin['"]/);
  assert.match(sessionSource, /purge_expired_chat_sessions/);
  assert.doesNotMatch(
    sessionSource,
    /\.from\(\s*['"](students|guardians|enrollments|payments|profiles|consult_requests|courses|classes|programs|teachers|enrollment_balances|cashier_students|class_seats)['"]/
  );

  // Toàn bộ src/ chỉ có đúng 2 tệp được phép import createAdminClient / @/lib/supabase/admin
  const walk = (dir: string): string[] => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries.flatMap((entry) => {
      const fullPath = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(fullPath) : [fullPath];
    });
  };
  const adminImporters: string[] = [];
  for (const file of walk(path.join(ROOT_DIR, 'src'))) {
    if (!/\.(ts|tsx|js|jsx|mjs)$/.test(file)) continue;
    const rel = path.relative(ROOT_DIR, file).replace(/\\/g, '/');
    if (rel === 'src/lib/supabase/admin.ts') continue;
    const content = fs.readFileSync(file, 'utf8');
    if (/@\/lib\/supabase\/admin|createAdminClient/.test(content)) {
      adminImporters.push(rel);
    }
  }
  assert.deepEqual(adminImporters.sort(), [
    'src/app/api/chat/_chatbot/session.ts',
    'src/services/accounts.service.ts',
  ]);

  // Cron route chỉ export GET/POST và không import createAdminClient
  const cronRoute = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/cron/chat-cleanup/route.ts'),
    'utf8'
  );
  assert.match(cronRoute, /export async function GET/);
  assert.match(cronRoute, /export async function POST/);
  assert.doesNotMatch(
    cronRoute,
    /export (async )?function (?!GET\b|POST\b)/
  );
  assert.doesNotMatch(cronRoute, /createAdminClient/);

  // Migration GL-49 khóa chặt quyền thực thi
  const migrationSql = fs.readFileSync(
    path.join(
      ROOT_DIR,
      'supabase/migrations/20261219100000_gl49_chat_retention_cleanup.sql'
    ),
    'utf8'
  );
  assert.match(
    migrationSql,
    /CREATE OR REPLACE FUNCTION public\.purge_expired_chat_sessions/
  );
  assert.match(
    migrationSql,
    /REVOKE ALL[\s\S]*purge_expired_chat_sessions[\s\S]*FROM PUBLIC, anon, authenticated;/
  );
  assert.match(
    migrationSql,
    /GRANT EXECUTE[\s\S]*purge_expired_chat_sessions[\s\S]*TO service_role;/
  );

  // vercel.json và .env.example
  const vercelJson = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8')
  ) as { crons?: Array<{ path: string; schedule: string }> };
  assert.ok(
    vercelJson.crons?.some(
      (c) => c.path === '/api/cron/chat-cleanup' && Boolean(c.schedule)
    )
  );

  const envExample = fs.readFileSync(
    path.join(ROOT_DIR, '.env.example'),
    'utf8'
  );
  assert.match(envExample, /^CRON_SECRET=/m);
});
