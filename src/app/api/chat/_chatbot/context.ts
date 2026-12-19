import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildRegistrationGuide,
  CHATBOT_CONFIG,
} from '@/app/api/chat/_chatbot/config';
import { createPublicClient } from '@/lib/supabase/public';
import type { PublicCourse, PublicOpenClass } from '@/types/database';

export type ChatIntent =
  | 'courses'
  | 'tuition'
  | 'classes'
  | 'registration'
  | 'general';

export interface PublicChatContext {
  intent: ChatIntent;
  courses: PublicCourse[];
  openClasses: PublicOpenClass[];
  registrationGuide: string;
  loadedSources?: {
    courses: boolean;
    openClasses: boolean;
  };
}

export interface ContextGroupSelection {
  intent: ChatIntent;
  includeCourses: boolean;
  includeOpenClasses: boolean;
  includeRegistrationGuide: boolean;
}

export class ChatbotContextError extends Error {
  readonly code: 'CONFIGURATION_ERROR' | 'QUERY_ERROR';

  constructor(code: 'CONFIGURATION_ERROR' | 'QUERY_ERROR', message: string) {
    super(message);
    this.name = 'ChatbotContextError';
    this.code = code;
  }
}

const TUITION_KEYWORDS = [
  'hoc phi',
  'gia',
  'bao nhieu tien',
  'chi phi',
  'tien hoc',
  'muc phi',
  'uu dai',
  'giam gia',
  'mien giam',
  'khuyen mai',
  'dong tien',
  'thu phi',
  'tra gop',
  'phi khoa',
] as const;

const CLASSES_KEYWORDS = [
  'khai giang',
  'lich hoc',
  'gio hoc',
  'ca hoc',
  'cuoi tuan',
  'chu nhat',
  'buoi toi',
  'buoi sang',
  'buoi chieu',
  'con cho',
  'het cho',
  'cho trong',
  'si so',
  'tuyen sinh',
  'mo lop',
  'lop nao',
  'cac lop',
  'lop dang',
  'lop hoc',
  'ma lop',
  'khi nao hoc',
  'bao gio hoc',
  'ngay bat dau',
] as const;

const REGISTRATION_KEYWORDS = [
  'dang ky',
  'ghi danh',
  'thu tuc',
  'quy trinh',
  'cach dang ky',
  'lam sao dang ky',
  'nguoi giam ho',
  'phu huynh',
  'duoi 18',
  'ho so',
  'tu van',
  'lien he',
  'hotline',
  'dat lich',
] as const;

const COURSES_KEYWORDS = [
  'khoa hoc',
  'chuong trinh',
  'trinh do',
  'lo trinh',
  'thoi luong',
  'bao nhieu tuan',
  'may tuan',
  'day gi',
  'dao tao',
  'ielts',
  'toeic',
  'giao tiep',
  'thieu nhi',
  'starters',
  'movers',
  'foundation',
  'intensive',
  'beginner',
  'intermediate',
  'cambridge',
  'thuong mai',
  'hsk',
] as const;

export function normalizeVietnameseText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesAnyKeyword(
  normalizedText: string,
  keywords: readonly string[]
): boolean {
  const padded = ` ${normalizedText.replace(/[^a-z0-9]+/g, ' ').trim()} `;
  return keywords.some((keyword) => padded.includes(` ${keyword} `));
}

/**
 * Phân loại câu hỏi theo từ khóa và chọn nhóm thông tin công khai tương ứng (`S14.2`).
 */
export function selectContextGroups(message: string): ContextGroupSelection {
  const normalized = normalizeVietnameseText(message);
  const hasTuition = matchesAnyKeyword(normalized, TUITION_KEYWORDS);
  const hasClasses = matchesAnyKeyword(normalized, CLASSES_KEYWORDS);
  const hasRegistration = matchesAnyKeyword(normalized, REGISTRATION_KEYWORDS);
  const hasCourses = matchesAnyKeyword(normalized, COURSES_KEYWORDS);

  let intent: ChatIntent = 'general';
  if (hasTuition) {
    intent = 'tuition';
  } else if (hasClasses) {
    intent = 'classes';
  } else if (hasRegistration) {
    intent = 'registration';
  } else if (hasCourses) {
    intent = 'courses';
  }

  let includeCourses = true;
  let includeOpenClasses = true;

  if (intent === 'classes') {
    includeOpenClasses = true;
    includeCourses = hasCourses || hasTuition;
  } else if (intent === 'courses') {
    includeCourses = true;
    includeOpenClasses = hasClasses || hasTuition;
  } else if (intent === 'registration') {
    includeCourses = hasCourses || hasTuition;
    includeOpenClasses = hasClasses || hasTuition;
  }

  return {
    intent,
    includeCourses,
    includeOpenClasses,
    includeRegistrationGuide: true,
  };
}

export function classifyIntent(message: string): ChatIntent {
  return selectContextGroups(message).intent;
}

function normalizePublicCourse(row: PublicCourse): PublicCourse {
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    program_name: String(row.program_name),
    level: String(row.level),
    duration_weeks: Number(row.duration_weeks),
    description: row.description === null ? null : String(row.description),
    list_price: Number(row.list_price),
  };
}

function normalizePublicOpenClass(row: PublicOpenClass): PublicOpenClass {
  return {
    class_id: String(row.class_id),
    code: String(row.code),
    course_name: String(row.course_name),
    start_date: String(row.start_date),
    schedule_text: row.schedule_text === null ? null : String(row.schedule_text),
    max_students: Number(row.max_students),
    remaining_seats: Number(row.remaining_seats),
    list_price: Number(row.list_price),
  };
}

function getConfiguredPublicClient(client?: SupabaseClient): SupabaseClient {
  if (client) {
    return client;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new ChatbotContextError(
      'CONFIGURATION_ERROR',
      'Thiếu cấu hình Supabase công khai cho chatbot.'
    );
  }
  return createPublicClient();
}

/**
 * Truy vấn dữ liệu chỉ từ hai view công khai `public_courses` và `public_open_classes`
 * qua `createPublicClient()` (`anon`, BR14, NFR10).
 */
export async function loadPublicContext(
  message: string,
  client?: SupabaseClient
): Promise<PublicChatContext> {
  const selection = selectContextGroups(message);
  const publicClient = getConfiguredPublicClient(client);

  const coursesPromise = selection.includeCourses
    ? publicClient
        .from('public_courses')
        .select(
          'id, code, name, program_name, level, duration_weeks, description, list_price'
        )
        .order('program_name', { ascending: true })
        .order('name', { ascending: true })
        .limit(CHATBOT_CONFIG.maxContextRowsPerView)
    : Promise.resolve({ data: [] as PublicCourse[], error: null });

  const openClassesPromise = selection.includeOpenClasses
    ? publicClient
        .from('public_open_classes')
        .select(
          'class_id, code, course_name, start_date, schedule_text, max_students, remaining_seats, list_price'
        )
        .order('start_date', { ascending: true })
        .order('code', { ascending: true })
        .limit(CHATBOT_CONFIG.maxContextRowsPerView)
    : Promise.resolve({ data: [] as PublicOpenClass[], error: null });

  const [coursesResult, openClassesResult] = await Promise.all([
    coursesPromise,
    openClassesPromise,
  ]);

  if (coursesResult.error || openClassesResult.error) {
    throw new ChatbotContextError(
      'QUERY_ERROR',
      'Không thể tải dữ liệu tuyển sinh công khai.'
    );
  }

  return {
    intent: selection.intent,
    courses: (coursesResult.data ?? []).map((row) =>
      normalizePublicCourse(row as PublicCourse)
    ),
    openClasses: (openClassesResult.data ?? []).map((row) =>
      normalizePublicOpenClass(row as PublicOpenClass)
    ),
    registrationGuide: selection.includeRegistrationGuide
      ? buildRegistrationGuide()
      : '',
    loadedSources: {
      courses: selection.includeCourses,
      openClasses: selection.includeOpenClasses,
    },
  };
}
