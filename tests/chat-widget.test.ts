import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CHATBOT_CONFIG,
  CONSULTATION_PATH,
} from '@/app/api/chat/_chatbot/config';
import { loadPublicContext } from '@/app/api/chat/_chatbot/context';
import { handleChatPost } from '@/app/api/chat/_chatbot/handler';
import { parseChatRequestBody } from '@/app/api/chat/_chatbot/validate';
import {
  buildChatApiRequestBody,
  buildRecentHistoryPayload,
  CHAT_PRIVACY_NOTICE,
  CHAT_SESSION_STORAGE_KEY,
  CHAT_WELCOME_MESSAGE,
  CHAT_WIDGET_CONSULTATION_PATH,
  CHAT_WIDGET_MAX_MESSAGE_LENGTH,
  CHAT_WIDGET_MAX_STORED_MESSAGES,
  CHAT_WIDGET_RECENT_HISTORY_TURNS,
  CHAT_WIDGET_REQUEST_TIMEOUT_MS,
  CHAT_WIDGET_SESSION_TTL_DAYS,
  CHAT_WIDGET_SESSION_TTL_MS,
  classifyChatFetchError,
  createFreshChatSession,
  createWelcomeMessage,
  generateChatSessionId,
  loadChatSession,
  parseChatApiResponse,
  resetChatSession,
  sanitizeConsultationUrl,
  saveChatSession,
  validateChatDraft,
  type ChatUiMessage,
  type StorageLike,
} from '@/components/chat/chat-client';
import { isValidUuid } from '@/lib/api/validators';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

function createMemoryStorage(options?: {
  throwOnGet?: boolean;
  throwOnSet?: boolean;
  throwOnRemove?: boolean;
}): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      if (options?.throwOnGet) {
        throw new Error('storage get error');
      }
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (options?.throwOnSet) {
        throw new Error('storage set error');
      }
      store.set(key, value);
    },
    removeItem(key: string) {
      if (options?.throwOnRemove) {
        throw new Error('storage remove error');
      }
      store.delete(key);
    },
  };
}

function createPublicViewMockClient(): SupabaseClient {
  const courses = [
    {
      id: 'c-ielts-fnd',
      code: 'IELTS-FND',
      name: 'IELTS Foundation 5.0+',
      program_name: 'Luyện thi IELTS',
      level: 'Intermediate',
      duration_weeks: 12,
      description: 'Xây nền tảng IELTS học thuật.',
      list_price: 5_500_000,
    },
  ];
  const openClasses = [
    {
      class_id: 'cls-ielts-1',
      code: 'IELTS-FND-K01',
      course_name: 'IELTS Foundation 5.0+',
      start_date: '2026-12-28',
      schedule_text: 'Thứ 2, 4, 6 (18:00 - 20:00)',
      max_students: 20,
      remaining_seats: 5,
      list_price: 5_500_000,
    },
  ];

  return {
    from(table: string) {
      const builder = {
        select() {
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?:
            | ((value: {
                data: Array<Record<string, unknown>> | null;
                error: { message: string } | null;
              }) => TResult1 | PromiseLike<TResult1>)
            | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          if (table === 'public_courses') {
            return Promise.resolve({ data: courses, error: null }).then(
              onfulfilled,
              onrejected
            );
          }
          if (table === 'public_open_classes') {
            return Promise.resolve({ data: openClasses, error: null }).then(
              onfulfilled,
              onrejected
            );
          }
          return Promise.resolve({
            data: null,
            error: { message: 'denied' },
          }).then(onfulfilled, onrejected);
        },
      };
      return builder;
    },
  } as unknown as SupabaseClient;
}

test('chat-client: hằng số đồng bộ với cấu hình chatbot server (_chatbot/config.ts)', () => {
  assert.equal(CHAT_WIDGET_MAX_MESSAGE_LENGTH, CHATBOT_CONFIG.maxMessageLength);
  assert.equal(CHAT_WIDGET_RECENT_HISTORY_TURNS, CHATBOT_CONFIG.recentHistoryTurns);
  assert.equal(CHAT_WIDGET_SESSION_TTL_DAYS, CHATBOT_CONFIG.sessionTtlDays);
  assert.equal(CHAT_WIDGET_CONSULTATION_PATH, CONSULTATION_PATH);
  assert.ok(CHAT_WIDGET_REQUEST_TIMEOUT_MS > CHATBOT_CONFIG.geminiTimeoutMs);
  assert.match(CHAT_PRIVACY_NOTICE, /30 ngày/);
  assert.match(CHAT_PRIVACY_NOTICE, /thông tin cá nhân/i);
  assert.ok(CHAT_WELCOME_MESSAGE.length > 10);
});

test('chat-client: sinh sessionId UUID hợp lệ ở cả randomUUID và nhánh fallback', () => {
  const nativeId = generateChatSessionId();
  assert.equal(isValidUuid(nativeId), true);

  const fallbackBytesId = generateChatSessionId({
    getRandomValues(arr) {
      for (let i = 0; i < arr.length; i += 1) {
        arr[i] = (i * 17 + 5) & 0xff;
      }
      return arr;
    },
  });
  assert.equal(isValidUuid(fallbackBytesId), true);

  const fallbackMathId = generateChatSessionId({});
  assert.equal(isValidUuid(fallbackMathId), true);
});

test('chat-client: vòng đời session localStorage (tạo mới, khôi phục, hết hạn 30 ngày, JSON hỏng, reset, lỗi storage)', () => {
  const now = 1_700_000_000_000;
  const storage = createMemoryStorage();

  // 1. Chưa có session -> tạo mới với TTL 30 ngày và lời chào
  const created = loadChatSession(storage, now);
  assert.equal(isValidUuid(created.sessionId), true);
  assert.equal(created.createdAt, now);
  assert.equal(created.expiresAt, now + CHAT_WIDGET_SESSION_TTL_MS);
  assert.equal(created.messages.length, 1);
  assert.equal(created.messages[0]?.isWelcome, true);
  assert.ok(storage.store.has(CHAT_SESSION_STORAGE_KEY));

  // 2. Lưu tin nhắn hợp lệ và đọc lại trong hạn 30 ngày
  const updated = {
    ...created,
    messages: [
      ...created.messages,
      { id: 'u1', sender: 'user' as const, content: 'Học phí IELTS?' },
      {
        id: 'b1',
        sender: 'bot' as const,
        content: 'Học phí 5.500.000 đồng.',
        outcome: 'answered' as const,
        suggestConsultation: false,
        consultationUrl: 'https://evil.example.com/phish',
      },
    ],
  };
  saveChatSession(storage, updated);

  const restored = loadChatSession(storage, now + 1000);
  assert.equal(restored.sessionId, created.sessionId);
  assert.equal(restored.messages.length, 3);
  assert.equal(
    restored.messages[2]?.consultationUrl,
    CHAT_WIDGET_CONSULTATION_PATH
  );

  // 3. Quá hạn 30 ngày (expiresAt <= now) -> xóa phiên cũ và cấp sessionId mới
  const expired = loadChatSession(
    storage,
    created.expiresAt
  );
  assert.notEqual(expired.sessionId, created.sessionId);
  assert.equal(expired.messages.length, 1);
  assert.equal(expired.messages[0]?.isWelcome, true);

  // 4. JSON hỏng hoặc sessionId không phải UUID -> tự phục hồi
  storage.setItem(CHAT_SESSION_STORAGE_KEY, '{broken-json');
  const recoveredFromBroken = loadChatSession(storage, now);
  assert.equal(isValidUuid(recoveredFromBroken.sessionId), true);

  storage.setItem(
    CHAT_SESSION_STORAGE_KEY,
    JSON.stringify({
      sessionId: 'not-a-uuid',
      createdAt: now,
      expiresAt: now + 10_000,
      messages: [],
    })
  );
  const recoveredFromInvalidId = loadChatSession(storage, now);
  assert.equal(isValidUuid(recoveredFromInvalidId.sessionId), true);
  assert.notEqual(recoveredFromInvalidId.sessionId, 'not-a-uuid');

  // 5. Reset phiên thủ công -> cấp UUID mới và xóa lịch sử cũ
  const reset = resetChatSession(storage, now + 5000);
  assert.equal(isValidUuid(reset.sessionId), true);
  assert.notEqual(reset.sessionId, recoveredFromInvalidId.sessionId);
  assert.equal(reset.messages.length, 1);

  // 6. Cắt giữ tối đa CHAT_WIDGET_MAX_STORED_MESSAGES tin nhắn
  const manyMessages: ChatUiMessage[] = Array.from(
    { length: CHAT_WIDGET_MAX_STORED_MESSAGES + 15 },
    (_, i) => ({
      id: `m-${i}`,
      sender: i % 2 === 0 ? 'user' : 'bot',
      content: `Tin nhắn ${i}`,
    })
  );
  saveChatSession(storage, {
    ...reset,
    messages: manyMessages,
  });
  const boundedRestored = loadChatSession(storage, now + 6000);
  assert.equal(boundedRestored.messages.length, CHAT_WIDGET_MAX_STORED_MESSAGES);
  assert.equal(boundedRestored.messages[0]?.id, 'm-15');

  // 7. Storage ném ngoại lệ không làm sập UI
  const brokenStorage = createMemoryStorage({
    throwOnGet: true,
    throwOnSet: true,
    throwOnRemove: true,
  });
  const safeSession = loadChatSession(brokenStorage, now);
  assert.equal(isValidUuid(safeSession.sessionId), true);
  assert.doesNotThrow(() => saveChatSession(brokenStorage, safeSession));
  assert.doesNotThrow(() => createFreshChatSession(now));
});

test('chat-client: validateChatDraft kiểm tra rỗng, đúng 500 ký tự và quá 500 ký tự (A6)', () => {
  const emptyRes = validateChatDraft('   \n\t  ');
  assert.equal(emptyRes.ok, false);
  if (!emptyRes.ok) {
    assert.equal(emptyRes.code, 'EMPTY');
  }

  const exactMax = 'a'.repeat(CHAT_WIDGET_MAX_MESSAGE_LENGTH);
  const okRes = validateChatDraft(`  ${exactMax}  `);
  assert.deepEqual(okRes, { ok: true, trimmed: exactMax });

  const overMax = 'b'.repeat(CHAT_WIDGET_MAX_MESSAGE_LENGTH + 1);
  const tooLongRes = validateChatDraft(overMax);
  assert.equal(tooLongRes.ok, false);
  if (!tooLongRes.ok) {
    assert.equal(tooLongRes.code, 'TOO_LONG');
    assert.match(tooLongRes.message, /500/);
  }
});

test('chat-client: buildRecentHistoryPayload & buildChatApiRequestBody khớp hợp đồng parseChatRequestBody (GL-45)', async () => {
  const session = createFreshChatSession(1_700_000_000_000);
  const messages: ChatUiMessage[] = [
    createWelcomeMessage(),
    { id: 'u1', sender: 'user', content: 'Câu hỏi 1' },
    { id: 'b1', sender: 'bot', content: 'Trả lời 1', outcome: 'answered' },
    { id: 'u2', sender: 'user', content: 'Câu hỏi 2' },
    {
      id: 'b2',
      sender: 'bot',
      content: 'Lỗi tạm thời',
      outcome: 'fallback_error',
    },
    { id: 'u3', sender: 'user', content: 'Câu hỏi 3' },
    { id: 'b3', sender: 'bot', content: 'Trả lời 3', outcome: 'answered' },
    { id: 'u4', sender: 'user', content: 'Câu hỏi 4' },
    { id: 'b4', sender: 'bot', content: 'Trả lời 4', outcome: 'no_data' },
    { id: 'u5', sender: 'user', content: 'Câu hỏi 5' },
    { id: 'b5', sender: 'bot', content: 'Trả lời 5', outcome: 'answered' },
    { id: 'u6', sender: 'user', content: 'Câu hỏi 6' },
    { id: 'b6', sender: 'bot', content: 'Trả lời 6', outcome: 'answered' },
  ];

  const recentHistory = buildRecentHistoryPayload(messages);
  assert.equal(
    recentHistory.length,
    CHAT_WIDGET_RECENT_HISTORY_TURNS * 2
  );
  assert.equal(
    recentHistory.some((entry) => entry.content === CHAT_WELCOME_MESSAGE),
    false
  );
  assert.equal(
    recentHistory.some((entry) => entry.content === 'Lỗi tạm thời'),
    false
  );
  assert.equal(recentHistory[0]?.content, 'Câu hỏi 3');
  assert.equal(recentHistory.at(-1)?.content, 'Trả lời 6');

  const requestBody = buildChatApiRequestBody({
    message: 'Lớp IELTS-FND-K01 khai giảng ngày nào?',
    sessionId: session.sessionId,
    messages,
  });

  const parsedByServer = await parseChatRequestBody(requestBody);
  assert.equal(parsedByServer.ok, true);
  if (parsedByServer.ok) {
    assert.equal(parsedByServer.data.sessionId, session.sessionId);
    assert.equal(
      parsedByServer.data.recentHistory.length,
      CHAT_WIDGET_RECENT_HISTORY_TURNS * 2
    );
  }
});

test('chat-client + handleChatPost: xử lý đủ answered, no_data (A1), out_of_scope/refused (A2-A5) và fallback_error (E1)', async () => {
  const session = createFreshChatSession();
  const mockClient = createPublicViewMockClient();
  const requestBody = buildChatApiRequestBody({
    message: 'Học phí khóa IELTS Foundation 5.0+ là bao nhiêu?',
    sessionId: session.sessionId,
    messages: session.messages,
  });

  // 1. answered
  const answeredRes = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(requestBody),
    }),
    {
      apiKey: 'fake-key',
      loadContext: (msg) => loadPublicContext(msg, mockClient),
      invokeGemini: async () => ({
        status: 'answered',
        answer: 'Học phí khóa IELTS Foundation 5.0+ là 5.500.000 đồng (12 tuần).',
      }),
    }
  );
  const parsedAnswered = parseChatApiResponse(
    answeredRes.status,
    await answeredRes.json(),
    session.sessionId
  );
  assert.equal(parsedAnswered.ok, true);
  if (parsedAnswered.ok) {
    assert.equal(parsedAnswered.outcome, 'answered');
    assert.equal(parsedAnswered.suggestConsultation, false);
    assert.equal(parsedAnswered.sessionId, session.sessionId);
  }

  // 2. no_data (A1) -> suggestConsultation = true, consultationUrl = /tu-van
  const noDataRes = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(requestBody),
    }),
    {
      apiKey: 'fake-key',
      loadContext: (msg) => loadPublicContext(msg, mockClient),
      invokeGemini: async () => ({
        status: 'no_data',
        answer:
          'Mình chưa có thông tin xác nhận cho lịch lớp cuối tuần. Bạn vui lòng gửi yêu cầu tư vấn.',
      }),
    }
  );
  const parsedNoData = parseChatApiResponse(
    noDataRes.status,
    await noDataRes.json(),
    session.sessionId
  );
  assert.equal(parsedNoData.ok, true);
  if (parsedNoData.ok) {
    assert.equal(parsedNoData.outcome, 'no_data');
    assert.equal(parsedNoData.suggestConsultation, true);
    assert.equal(parsedNoData.consultationUrl, '/tu-van');
  }

  // 3. fallback_error khi Gemini gián đoạn (E1)
  const fallbackRes = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(requestBody),
    }),
    {
      apiKey: 'fake-key',
      loadContext: (msg) => loadPublicContext(msg, mockClient),
      invokeGemini: async () => null,
    }
  );
  const parsedFallback = parseChatApiResponse(
    fallbackRes.status,
    await fallbackRes.json(),
    session.sessionId
  );
  assert.equal(parsedFallback.ok, true);
  if (parsedFallback.ok) {
    assert.equal(parsedFallback.outcome, 'fallback_error');
    assert.equal(parsedFallback.suggestConsultation, true);
    assert.equal(parsedFallback.consultationUrl, '/tu-van');
  }

  // 4. Đồng bộ sessionId khi server trả về UUID mới (chuẩn bị cho GL-49)
  const rotatedServerId = '123e4567-e89b-42d3-a456-426614174000';
  const synced = parseChatApiResponse(
    200,
    {
      reply: 'Thông tin hợp lệ.',
      outcome: 'refused',
      suggestConsultation: true,
      consultationUrl: '/tu-van',
      sessionId: rotatedServerId,
    },
    session.sessionId
  );
  assert.equal(synced.ok, true);
  if (synced.ok) {
    assert.equal(synced.sessionId, rotatedServerId);
    assert.equal(synced.outcome, 'refused');
    assert.equal(synced.suggestConsultation, true);
  }
});

test('chat-client: xử lý lỗi 429, 400, 500, timeout, lỗi mạng (giữ nguyên draft) & sanitize URL', () => {
  const fallbackSessionId = '123e4567-e89b-42d3-a456-426614174000';

  const rateLimited = parseChatApiResponse(
    429,
    { error: 'Bạn đang gửi tin quá nhanh. Vui lòng đợi một chút rồi gửi lại.' },
    fallbackSessionId
  );
  assert.equal(rateLimited.ok, false);
  if (!rateLimited.ok) {
    assert.equal(rateLimited.kind, 'rate_limited');
    assert.equal(rateLimited.preserveDraft, true);
    assert.match(rateLimited.message, /quá nhanh/);
  }

  const badRequest = parseChatApiResponse(
    400,
    { error: 'Nội dung câu hỏi không được vượt quá 500 ký tự.' },
    fallbackSessionId
  );
  assert.equal(badRequest.ok, false);
  if (!badRequest.ok) {
    assert.equal(badRequest.kind, 'validation');
    assert.equal(badRequest.preserveDraft, true);
  }

  const serverError = parseChatApiResponse(503, null, fallbackSessionId);
  assert.equal(serverError.ok, false);
  if (!serverError.ok) {
    assert.equal(serverError.kind, 'service_error');
    assert.equal(serverError.preserveDraft, true);
    assert.equal(serverError.suggestConsultation, true);
    assert.equal(serverError.consultationUrl, '/tu-van');
  }

  const abortErr = Object.assign(new Error('Aborted'), { name: 'AbortError' });
  const timeoutInfo = classifyChatFetchError(abortErr);
  assert.equal(timeoutInfo.kind, 'timeout');
  assert.equal(timeoutInfo.preserveDraft, true);
  assert.equal(timeoutInfo.suggestConsultation, true);
  assert.equal(timeoutInfo.consultationUrl, '/tu-van');

  const networkInfo = classifyChatFetchError(new TypeError('Failed to fetch'));
  assert.equal(networkInfo.kind, 'network');
  assert.equal(networkInfo.preserveDraft, true);
  assert.equal(networkInfo.suggestConsultation, true);

  assert.equal(sanitizeConsultationUrl('/tu-van'), '/tu-van');
  assert.equal(sanitizeConsultationUrl('https://evil.test'), '/tu-van');
  assert.equal(sanitizeConsultationUrl('//evil.test'), '/tu-van');
  assert.equal(sanitizeConsultationUrl('javascript:alert(1)'), '/tu-van');
});

test('GL-46 hợp đồng tĩnh: BR18, NFR10, phạm vi trang công khai và ranh giới GL-49', () => {
  const widgetSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/chat/ChatWidget.tsx'),
    'utf8'
  );
  assert.match(widgetSource, /fetch\('\/api\/chat'/);
  assert.match(widgetSource, /CHAT_PRIVACY_NOTICE/);
  assert.match(widgetSource, /Liên hệ nhân viên/);
  assert.match(widgetSource, /Đến biểu mẫu tư vấn/);
  assert.match(widgetSource, /Trợ lý AI đang gián đoạn/);
  assert.match(widgetSource, /Bắt đầu cuộc trò chuyện mới/);
  assert.doesNotMatch(widgetSource, /GEMINI_API_KEY|SUPABASE_SERVICE_ROLE_KEY/);

  const clientSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/components/chat/chat-client.ts'),
    'utf8'
  );
  assert.doesNotMatch(
    clientSource,
    /GEMINI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|createAdminClient|createPublicClient/
  );

  // Chỉ gắn ở 2 trang công khai (/ và /tu-van), không gắn vào dashboard hay login
  const homeSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/page.tsx'),
    'utf8'
  );
  assert.match(homeSource, /ChatWidget/);

  const consultPageSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/tu-van/page.tsx'),
    'utf8'
  );
  assert.match(consultPageSource, /ChatWidget/);

  const dashboardLayoutSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(dashboard)/layout.tsx'),
    'utf8'
  );
  assert.doesNotMatch(dashboardLayoutSource, /ChatWidget/);

  const loginPageSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/(auth)/login/page.tsx'),
    'utf8'
  );
  assert.doesNotMatch(loginPageSource, /ChatWidget/);

  // Kiểm tra trạng thái GL-49 (session.ts đã hoàn thiện)
  const sessionSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/chat/_chatbot/session.ts'),
    'utf8'
  );
  assert.doesNotMatch(sessionSource, /TODO: Triển khai/);
});
