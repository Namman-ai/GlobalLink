import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Client công khai (anon key, không mang phiên người dùng).
 * Chỉ dùng cho trang chủ công khai (SC12) và bước tải ngữ cảnh chatbot
 * để đọc hai view `public_courses` và `public_open_classes` (BR14, NFR10).
 */
export function createPublicClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );
}
