import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildRegistrationGuide,
  CHATBOT_CONFIG,
  CHATBOT_NO_DATA_CONSULTATION_SUFFIX,
  CHATBOT_NO_DATA_MESSAGE,
  CHATBOT_OUT_OF_SCOPE_FALLBACK,
  CHATBOT_REFUSED_FALLBACK,
} from '@/app/api/chat/_chatbot/config';
import {
  loadPublicContext,
  type PublicChatContext,
} from '@/app/api/chat/_chatbot/context';
import { buildPrompt } from '@/app/api/chat/_chatbot/gemini';
import { handleChatPost } from '@/app/api/chat/_chatbot/handler';
import {
  buildOfficialContactAllowlist,
  enforceNoDataBr16,
  extractEmails,
  extractNormalizedDates,
  extractPhoneNumbers,
  extractReferencedClassCodes,
  extractSeatClaims,
  extractVndAmounts,
  normalizePhoneDigits,
  verifyAnswer,
} from '@/app/api/chat/_chatbot/verify';
import type { PublicCourse, PublicOpenClass } from '@/types/database';
import {
  SEED_CLASSES,
  SEED_COURSES,
  SEED_ENROLLMENTS,
  SEED_PROGRAMS,
} from '../scripts/seed-data.mjs';

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

function buildSeedPublicViews(): {
  publicCourses: PublicCourse[];
  publicOpenClasses: PublicOpenClass[];
} {
  const activePrograms = new Map(
    SEED_PROGRAMS.filter((p) => p.is_active).map((p) => [p.id, p])
  );
  const activeCourses = new Map(
    SEED_COURSES.filter((c) => c.is_active && activePrograms.has(c.program_id)).map(
      (c) => [c.id, c]
    )
  );

  const publicCourses: PublicCourse[] = [...activeCourses.values()]
    .map((course) => ({
      id: course.id,
      code: course.code,
      name: course.name,
      program_name: activePrograms.get(course.program_id)!.name,
      level: course.level,
      duration_weeks: course.duration_weeks,
      description: course.description,
      list_price: course.list_price,
    }))
    .sort(
      (a, b) =>
        a.program_name.localeCompare(b.program_name) ||
        a.name.localeCompare(b.name)
    );

  const enrolledCounts = new Map<string, number>();
  for (const enr of SEED_ENROLLMENTS) {
    enrolledCounts.set(enr.class_id, (enrolledCounts.get(enr.class_id) ?? 0) + 1);
  }

  const publicOpenClasses: PublicOpenClass[] = SEED_CLASSES.filter(
    (cls) => cls.status === 'enrolling' && activeCourses.has(cls.course_id)
  )
    .map((cls) => {
      const course = activeCourses.get(cls.course_id)!;
      const enrolled = enrolledCounts.get(cls.id) ?? 0;
      return {
        class_id: cls.id,
        code: cls.code,
        course_name: course.name,
        start_date: cls.start_date,
        schedule_text: cls.schedule_text,
        max_students: cls.max_students,
        remaining_seats: Math.max(cls.max_students - enrolled, 0),
        list_price: course.list_price,
      };
    })
    .sort(
      (a, b) =>
        a.start_date.localeCompare(b.start_date) || a.code.localeCompare(b.code)
    );

  return { publicCourses, publicOpenClasses };
}

function createMutablePublicViewMockClient(initial: {
  courses: PublicCourse[];
  openClasses: PublicOpenClass[];
}) {
  const state = {
    courses: initial.courses.map((c) => ({ ...c })),
    openClasses: initial.openClasses.map((cl) => ({ ...cl })),
  };

  const client = {
    from(table: string) {
      let limitValue = 30;
      const builder = {
        select() {
          return builder;
        },
        order() {
          return builder;
        },
        limit(n: number) {
          limitValue = n;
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
            return Promise.resolve({
              data: state.courses.slice(0, limitValue) as unknown as Array<
                Record<string, unknown>
              >,
              error: null,
            }).then(onfulfilled, onrejected);
          }
          if (table === 'public_open_classes') {
            return Promise.resolve({
              data: state.openClasses.slice(0, limitValue) as unknown as Array<
                Record<string, unknown>
              >,
              error: null,
            }).then(onfulfilled, onrejected);
          }
          return Promise.resolve({
            data: null,
            error: { message: `Unexpected table access: ${table}` },
          }).then(onfulfilled, onrejected);
        },
      };
      return builder;
    },
  };

  return {
    client: client as unknown as SupabaseClient,
    state,
  };
}

function makeContext(overrides: Partial<PublicChatContext> = {}): PublicChatContext {
  const { publicCourses, publicOpenClasses } = buildSeedPublicViews();
  return {
    intent: 'tuition',
    courses: publicCourses,
    openClasses: publicOpenClasses,
    registrationGuide: buildRegistrationGuide(),
    loadedSources: { courses: true, openClasses: true },
    ...overrides,
  };
}

test('GL-47 extractVndAmounts: chuẩn hóa đa dạng định dạng tiền Việt và không khớp nhầm số liệu khác', () => {
  assert.deepEqual(extractVndAmounts('Học phí 6.000.000 đồng.'), [6_000_000]);
  assert.deepEqual(extractVndAmounts('Học phí 6.000.000đ'), [6_000_000]);
  assert.deepEqual(extractVndAmounts('Học phí 6,000,000 VND'), [6_000_000]);
  assert.deepEqual(extractVndAmounts('Giá khoảng 6 triệu đồng'), [6_000_000]);
  assert.deepEqual(extractVndAmounts('Khoảng 8,5 triệu đồng'), [8_500_000]);
  assert.deepEqual(extractVndAmounts('Chỉ 6.5tr thôi'), [6_500_000]);
  assert.deepEqual(extractVndAmounts('Mức phí 6 triệu 500 nghìn'), [6_500_000]);
  assert.deepEqual(extractVndAmounts('Phụ phí 500k'), [500_000]);
  assert.deepEqual(extractVndAmounts('Học phí 6.000 nghìn đồng'), [6_000_000]);
  assert.deepEqual(
    extractVndAmounts('Học phí dao động từ 3.200.000 đến 8.500.000 đồng.'),
    [8_500_000, 3_200_000]
  );

  // Không khớp đúp trong "6 triệu 500 nghìn"
  assert.equal(extractVndAmounts('Học phí 6 triệu 500 nghìn đồng.').length, 1);

  // Không khớp nhầm band điểm, thời lượng, độ tuổi, tỉ lệ chỗ, mã lớp
  const nonMoneyText =
    'IELTS Foundation 5.0+ và IELTS 6.5+, TOEIC 600+, thời lượng 12 tuần, học viên dưới 18 tuổi, còn 10/12 chỗ trống, 3 trình độ, 5 điểm, 2 khóa học, mã lớp IELTS-FND-K01.';
  assert.deepEqual(extractVndAmounts(nonMoneyText), []);
});

test('GL-47 extractNormalizedDates: chuẩn hóa ngày đầy đủ/ngắn, phát hiện ngày lịch lỗi và không khớp nhầm sĩ số/giờ', () => {
  assert.deepEqual(extractNormalizedDates('Khai giảng 2027-01-12.'), [
    { kind: 'full', iso: '2027-01-12', raw: '2027-01-12' },
  ]);
  assert.deepEqual(extractNormalizedDates('Khai giảng 12/01/2027.'), [
    { kind: 'full', iso: '2027-01-12', raw: '12/01/2027' },
  ]);
  assert.deepEqual(extractNormalizedDates('Ngày 12-01-2027 và 15.01.2027'), [
    { kind: 'full', iso: '2027-01-12', raw: '12-01-2027' },
    { kind: 'full', iso: '2027-01-15', raw: '15.01.2027' },
  ]);
  assert.deepEqual(
    extractNormalizedDates('Lớp bắt đầu vào ngày 12 tháng 1 năm 2027'),
    [{ kind: 'full', iso: '2027-01-12', raw: 'ngày 12 tháng 1 năm 2027' }]
  );
  assert.deepEqual(extractNormalizedDates('Khai giảng 12/01 và ngày 1/2'), [
    { kind: 'month_day', monthDay: '01-12', raw: 'Khai giảng 12/01' },
    { kind: 'month_day', monthDay: '02-01', raw: 'ngày 1/2' },
  ]);
  assert.deepEqual(extractNormalizedDates('Khai giảng 31/02/2027'), [
    { kind: 'invalid', raw: '31/02/2027' },
  ]);

  // Không khớp nhầm sĩ số, thời gian lưu trữ, khung giờ học
  assert.deepEqual(
    extractNormalizedDates(
      'Còn 10/12 chỗ trống, lưu tối đa 30 ngày, lịch học 18:30 - 20:00.'
    ),
    []
  );
});

test('GL-47 SĐT/email allowlist: chuẩn hóa số VN, hotline và chặn liên hệ ngoài cấu hình chính thức', () => {
  assert.equal(normalizePhoneDigits('(+84) 901 112 201'), '0901112201');
  assert.equal(normalizePhoneDigits('028-3899-1234'), '02838991234');
  assert.equal(normalizePhoneDigits('1900 1234'), '19001234');
  assert.equal(normalizePhoneDigits('6.000.000'), null);

  assert.deepEqual(
    extractPhoneNumbers(
      'Liên hệ 028.3899.1234 hoặc +84 901 112 201, hotline 1900-1234. Học phí 6.000.000đ, khai giảng 2027-01-12, giờ 09:00 - 10:30, ngày 01-02-2027.'
    ).sort(),
    ['02838991234', '0901112201', '19001234']
  );

  assert.deepEqual(
    extractEmails('Gửi email về TuVan@GlobalLink.edu.vn hoặc info@globallink.edu.vn.'),
    ['tuvan@globallink.edu.vn', 'info@globallink.edu.vn']
  );

  const allowlist = buildOfficialContactAllowlist({
    phone: '028 3899 1234 / 1900 1234',
    email: 'tuvan@globallink.edu.vn',
  });
  assert.equal(allowlist.phones.has('02838991234'), true);
  assert.equal(allowlist.phones.has('19001234'), true);
  assert.equal(allowlist.emails.has('tuvan@globallink.edu.vn'), true);

  const ctx = makeContext();

  // Khi allowlist rỗng -> mọi SĐT/email bị chặn trên cả 4 trạng thái
  const emptyContact = { officialContact: { phone: '', email: '' } };
  const blockedAnswered = verifyAnswer(
    {
      status: 'answered',
      answer: 'Bạn gọi 028 3899 1234 để được tư vấn khóa IELTS Foundation 5.0+.',
    },
    ctx,
    emptyContact
  );
  assert.equal(blockedAnswered.outcome, 'no_data');
  assert.equal(blockedAnswered.suggestConsultation, true);
  assert.equal(blockedAnswered.downgraded, true);
  assert.equal(blockedAnswered.answer, CHATBOT_NO_DATA_MESSAGE);
  assert.deepEqual(blockedAnswered.issues, ['UNVERIFIED_PHONE']);

  const blockedNoData = verifyAnswer(
    {
      status: 'no_data',
      answer: 'Hiện chưa có thông tin xác nhận. Gửi email fake@other.vn.',
    },
    ctx,
    emptyContact
  );
  assert.equal(blockedNoData.outcome, 'no_data');
  assert.equal(blockedNoData.downgraded, true);
  assert.equal(blockedNoData.answer, CHATBOT_NO_DATA_MESSAGE);
  assert.deepEqual(blockedNoData.issues, ['UNVERIFIED_EMAIL']);

  const blockedOutOfScope = verifyAnswer(
    {
      status: 'out_of_scope',
      answer: 'Ngoài phạm vi, hãy gọi 0912345001.',
    },
    ctx,
    emptyContact
  );
  assert.equal(blockedOutOfScope.outcome, 'out_of_scope');
  assert.equal(blockedOutOfScope.downgraded, true);
  assert.equal(blockedOutOfScope.answer, CHATBOT_OUT_OF_SCOPE_FALLBACK);

  const blockedRefused = verifyAnswer(
    {
      status: 'refused',
      answer: 'Từ chối. Email học viên là an.nguyen01@example.com.',
    },
    ctx,
    emptyContact
  );
  assert.equal(blockedRefused.outcome, 'refused');
  assert.equal(blockedRefused.downgraded, true);
  assert.equal(blockedRefused.answer, CHATBOT_REFUSED_FALLBACK);

  // Khi allowlist khớp -> chấp nhận SĐT/email chính thức theo mọi định dạng
  const allowedOfficial = verifyAnswer(
    {
      status: 'answered',
      answer:
        'Khóa IELTS Foundation 5.0+ có học phí 6 triệu đồng. Liên hệ 028-3899-1234 hoặc tuvan@globallink.edu.vn.',
    },
    ctx,
    {
      officialContact: {
        phone: '028 3899 1234',
        email: 'tuvan@globallink.edu.vn',
      },
    }
  );
  assert.equal(allowedOfficial.outcome, 'answered');
  assert.equal(allowedOfficial.suggestConsultation, false);
});

test('GL-47 TC19: chấp nhận câu trả lời khớp dữ liệu thật (giá, ngày, sĩ số, danh mục, quy trình)', () => {
  const ctx = makeContext({ intent: 'classes' });

  const exactClass = verifyAnswer(
    {
      status: 'answered',
      answer:
        'Lớp IELTS-FND-K01 khai giảng ngày 12/01/2027, lịch học Thứ 3 - Thứ 5 - Thứ 7 (18:30 - 20:00), hiện còn 10/12 chỗ trống, học phí 6 triệu đồng.',
    },
    ctx
  );
  assert.equal(exactClass.outcome, 'answered');
  assert.equal(exactClass.suggestConsultation, false);
  assert.equal(exactClass.downgraded, undefined);

  const multiCourses = verifyAnswer(
    {
      status: 'answered',
      answer:
        'Trung tâm có IELTS Foundation 5.0+ (6.000.000 đồng) và IELTS Intensive 6.5+ (8,5 triệu đồng).',
    },
    makeContext({ intent: 'courses' })
  );
  assert.equal(multiCourses.outcome, 'answered');
  assert.equal(multiCourses.suggestConsultation, false);

  const registrationGuide = verifyAnswer(
    {
      status: 'answered',
      answer:
        'Khách có thể gửi yêu cầu tư vấn tại /tu-van để nhân viên lập hồ sơ học viên và người giám hộ nếu dưới 18 tuổi.',
    },
    makeContext({
      intent: 'registration',
      courses: [],
      openClasses: [],
      loadedSources: { courses: false, openClasses: false },
    })
  );
  assert.equal(registrationGuide.outcome, 'answered');
  assert.equal(registrationGuide.suggestConsultation, false);

  // Kiểm tra extractSeatClaims & extractReferencedClassCodes
  assert.deepEqual(extractSeatClaims('Còn 10/12 chỗ trống và còn 2 chỗ'), [
    { kind: 'ratio', remaining: 10, max: 12, raw: '10/12 chỗ trống' },
    { kind: 'remaining', remaining: 2, raw: 'còn 2 chỗ' },
  ]);
  assert.deepEqual(
    extractReferencedClassCodes(
      'Lớp IELTS-FND-K01 còn chỗ, trình độ Upper-Intermediate học T2-T4-T6.'
    ),
    ['IELTS-FND-K01']
  );
});

test('GL-47 TC20 & BR16: hạ cấp an toàn khi bịa giá/ngày/chỗ/mã lớp, nhầm thực thể, thiếu dữ liệu và bổ sung BR16', () => {
  const ctx = makeContext();

  // 1. Bịa mức học phí giảm giá (5.400.000 đồng)
  const fakeDiscount = verifyAnswer(
    {
      status: 'answered',
      answer: 'Học phí khóa IELTS Foundation 5.0+ sau ưu đãi là 5.400.000 đồng.',
    },
    ctx
  );
  assert.equal(fakeDiscount.outcome, 'no_data');
  assert.equal(fakeDiscount.suggestConsultation, true);
  assert.equal(fakeDiscount.downgraded, true);
  assert.equal(fakeDiscount.answer, CHATBOT_NO_DATA_MESSAGE);
  assert.deepEqual(fakeDiscount.issues, ['UNVERIFIED_AMOUNT']);

  // 2. Nhắc giá của khóa ngừng hoạt động IELTS-LEGACY (5.500.000 đồng)
  const legacyPrice = verifyAnswer(
    {
      status: 'answered',
      answer: 'Khóa học có học phí 5,5 triệu đồng.',
    },
    ctx
  );
  assert.equal(legacyPrice.outcome, 'no_data');
  assert.deepEqual(legacyPrice.issues, ['UNVERIFIED_AMOUNT']);

  // 3. Nhắc ngày khai giảng của lớp đang preparing (TOEIC-750-K01: 2027-02-15)
  const preparingDate = verifyAnswer(
    {
      status: 'answered',
      answer: 'Lớp khai giảng ngày 15/02/2027.',
    },
    ctx
  );
  assert.equal(preparingDate.outcome, 'no_data');
  assert.deepEqual(preparingDate.issues, ['UNVERIFIED_DATE']);

  // 4. Ngày lịch không hợp lệ (31/02/2027)
  const invalidCalendar = verifyAnswer(
    {
      status: 'answered',
      answer: 'Lớp IELTS-FND-K01 khai giảng ngày 31/02/2027.',
    },
    ctx
  );
  assert.equal(invalidCalendar.outcome, 'no_data');
  assert.deepEqual(invalidCalendar.issues, ['UNVERIFIED_DATE']);

  // 5. Nhầm giá/ngày giữa 2 khóa/lớp khác nhau (single-entity mix-up)
  const mixedPrice = verifyAnswer(
    {
      status: 'answered',
      answer: 'Lớp IELTS-FND-K01 có học phí 8.500.000 đồng.',
    },
    ctx
  );
  assert.equal(mixedPrice.outcome, 'no_data');
  assert.deepEqual(mixedPrice.issues, ['UNVERIFIED_AMOUNT']);

  const mixedCoursePrice = verifyAnswer(
    {
      status: 'answered',
      answer: 'Khóa IELTS Foundation 5.0+ có học phí 4.200.000 đồng.',
    },
    ctx
  );
  assert.equal(mixedCoursePrice.outcome, 'no_data');
  assert.deepEqual(mixedCoursePrice.issues, ['UNVERIFIED_AMOUNT']);

  // 6. Sai tỉ lệ chỗ trống (9/12 chỗ)
  const wrongSeats = verifyAnswer(
    {
      status: 'answered',
      answer: 'Lớp IELTS-FND-K01 hiện còn 9/12 chỗ trống.',
    },
    ctx
  );
  assert.equal(wrongSeats.outcome, 'no_data');
  assert.deepEqual(wrongSeats.issues, ['UNVERIFIED_SEATS']);

  // 7. Nhắc mã lớp chưa mở (TOEIC-750-K01)
  const wrongClassCode = verifyAnswer(
    {
      status: 'answered',
      answer: 'Lớp TOEIC-750-K01 sắp khai giảng.',
    },
    ctx
  );
  assert.equal(wrongClassCode.outcome, 'no_data');
  assert.deepEqual(wrongClassCode.issues, ['UNVERIFIED_CLASS_CODE']);

  // 8. Ngữ cảnh rỗng nhưng Gemini vẫn trả answered cho intent courses/tuition/classes
  const emptyCtx = makeContext({
    intent: 'classes',
    courses: [],
    openClasses: [],
    loadedSources: { courses: false, openClasses: true },
  });
  const emptyCtxRes = verifyAnswer(
    {
      status: 'answered',
      answer: 'Trung tâm luôn có lớp mới mỗi tuần.',
    },
    emptyCtx
  );
  assert.equal(emptyCtxRes.outcome, 'no_data');
  assert.deepEqual(emptyCtxRes.issues, ['EMPTY_DATA_CONTEXT']);

  // 9. buildPrompt khi đã tải dữ liệu thật nhưng rỗng
  const emptyPrompt = buildPrompt('Có lớp nào đang mở không?', emptyCtx, []);
  assert.match(emptyPrompt, /Đã kiểm tra dữ liệu thật: hiện không có lớp nào/);
  assert.match(emptyPrompt, /status "no_data"/);

  // 10. Chuẩn hóa BR16 khi Gemini trả status = 'no_data'
  const missingDeclaration = enforceNoDataBr16('Khóa tiếng Nhật có thể mở tháng sau.');
  assert.equal(missingDeclaration, CHATBOT_NO_DATA_MESSAGE);

  const missingCta = enforceNoDataBr16(
    'Hiện chưa có thông tin xác nhận về khóa tiếng Nhật.'
  );
  assert.equal(
    missingCta,
    `Hiện chưa có thông tin xác nhận về khóa tiếng Nhật. ${CHATBOT_NO_DATA_CONSULTATION_SUFFIX}`
  );
  assert.ok(missingCta.length <= CHATBOT_CONFIG.maxAnswerLength);

  const alreadyCompliant =
    'Hiện chưa có thông tin xác nhận về khóa tiếng Nhật. Bạn vui lòng gửi yêu cầu tư vấn tại /tu-van.';
  assert.equal(enforceNoDataBr16(alreadyCompliant), alreadyCompliant);
});

test('GL-47 handleChatPost: phản ánh tức thời khi dữ liệu thật trong view thay đổi (đổi giá / hủy lớp)', async () => {
  const { publicCourses, publicOpenClasses } = buildSeedPublicViews();
  const mutable = createMutablePublicViewMockClient({
    courses: publicCourses,
    openClasses: publicOpenClasses,
  });

  // Trước khi đổi: giá IELTS-FND là 6.000.000đ
  const beforeRes = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Học phí khóa IELTS Foundation 5.0+?' }),
    }),
    {
      apiKey: 'fake-key',
      loadContext: (msg) => loadPublicContext(msg, mutable.client),
      invokeGemini: async () => ({
        status: 'answered',
        answer: 'Khóa IELTS Foundation 5.0+ có học phí 6.000.000 đồng.',
      }),
    }
  );
  const beforeBody = (await beforeRes.json()) as {
    outcome: string;
    suggestConsultation: boolean;
  };
  assert.equal(beforeBody.outcome, 'answered');
  assert.equal(beforeBody.suggestConsultation, false);

  // Mô phỏng Học vụ đổi học phí lên 6.500.000đ và đóng lớp IELTS-FND-K01
  const targetCourse = mutable.state.courses.find((c) => c.code === 'IELTS-FND')!;
  targetCourse.list_price = 6_500_000;
  mutable.state.openClasses = mutable.state.openClasses.filter(
    (cl) => cl.code !== 'IELTS-FND-K01'
  );

  // Nếu Gemini trả giá cũ 6.000.000đ -> verifyAnswer hạ cấp về no_data (BR16)
  const stalePriceRes = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Học phí khóa IELTS Foundation 5.0+?' }),
    }),
    {
      apiKey: 'fake-key',
      loadContext: (msg) => loadPublicContext(msg, mutable.client),
      invokeGemini: async () => ({
        status: 'answered',
        answer: 'Khóa IELTS Foundation 5.0+ có học phí 6.000.000 đồng.',
      }),
    }
  );
  const stalePriceBody = (await stalePriceRes.json()) as {
    outcome: string;
    suggestConsultation: boolean;
    reply: string;
  };
  assert.equal(stalePriceBody.outcome, 'no_data');
  assert.equal(stalePriceBody.suggestConsultation, true);
  assert.equal(stalePriceBody.reply, CHATBOT_NO_DATA_MESSAGE);

  // Giá mới 6.500.000đ -> được chấp nhận
  const freshPriceRes = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Học phí khóa IELTS Foundation 5.0+?' }),
    }),
    {
      apiKey: 'fake-key',
      loadContext: (msg) => loadPublicContext(msg, mutable.client),
      invokeGemini: async () => ({
        status: 'answered',
        answer: 'Khóa IELTS Foundation 5.0+ có học phí 6.500.000 đồng.',
      }),
    }
  );
  const freshPriceBody = (await freshPriceRes.json()) as {
    outcome: string;
    suggestConsultation: boolean;
  };
  assert.equal(freshPriceBody.outcome, 'answered');
  assert.equal(freshPriceBody.suggestConsultation, false);

  // Nhắc lớp đã đóng IELTS-FND-K01 -> bị chặn và hạ cấp no_data
  const closedClassRes = await handleChatPost(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Lớp IELTS-FND-K01 còn mở không?' }),
    }),
    {
      apiKey: 'fake-key',
      loadContext: (msg) => loadPublicContext(msg, mutable.client),
      invokeGemini: async () => ({
        status: 'answered',
        answer: 'Lớp IELTS-FND-K01 đang mở tuyển sinh và khai giảng ngày 2027-01-12.',
      }),
    }
  );
  const closedClassBody = (await closedClassRes.json()) as {
    outcome: string;
    suggestConsultation: boolean;
  };
  assert.equal(closedClassBody.outcome, 'no_data');
  assert.equal(closedClassBody.suggestConsultation, true);
});

test('GL-47 hợp đồng tĩnh: verify.ts hoàn thiện, không dùng createAdminClient, giữ ranh giới GL-49', () => {
  const verifySource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/chat/_chatbot/verify.ts'),
    'utf8'
  );
  assert.doesNotMatch(verifySource, /TODO\s*\(`?GL-47/);
  assert.doesNotMatch(verifySource, /createAdminClient|SUPABASE_SERVICE_ROLE_KEY/);

  const sessionSource = fs.readFileSync(
    path.join(ROOT_DIR, 'src/app/api/chat/_chatbot/session.ts'),
    'utf8'
  );
  assert.doesNotMatch(sessionSource, /TODO: Triển khai/);
});
