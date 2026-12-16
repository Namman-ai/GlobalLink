import type { PublicChatContext } from '@/app/api/chat/_chatbot/context';

export interface GeminiRawResponse {
  status: 'answered' | 'no_data' | 'out_of_scope' | 'refused';
  answer: string;
}

/**
 * Dựng lời nhắc có khối `<du_lieu>`, vài lượt hội thoại gần nhất và `<cau_hoi_khach>` (mục 4.6.4).
 * TODO: Cài đặt dựng prompt và gọi `@google/genai` với timeout 10 giây, nhiệt độ 0.2.
 */
export function buildPrompt(
  question: string,
  context: PublicChatContext,
  recentHistory: Array<{ sender: 'user' | 'bot'; content: string }>
): string {
  void context;
  void recentHistory;
  return question;
}

export async function callGemini(prompt: string): Promise<GeminiRawResponse | null> {
  void prompt;
  return null;
}
