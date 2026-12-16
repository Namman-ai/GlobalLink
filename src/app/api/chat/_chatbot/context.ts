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
}

/**
 * Phân loại câu hỏi theo từ khóa và tải dữ liệu chỉ từ hai view công khai
 * `public_courses` và `public_open_classes` qua `createPublicClient()` (mục 4.6.3).
 * TODO: Triển khai truy vấn Supabase view công khai sau khi có migration SQL.
 */
export function classifyIntent(message: string): ChatIntent {
  void message;
  return 'general';
}

export async function loadPublicContext(
  message: string
): Promise<PublicChatContext> {
  return {
    intent: classifyIntent(message),
    courses: [],
    openClasses: [],
    registrationGuide: '',
  };
}
