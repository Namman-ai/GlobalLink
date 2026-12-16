import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Client dùng `SUPABASE_SERVICE_ROLE_KEY` (vượt qua RLS).
 * Theo mục 4.1.4 và 4.6.7 của Chương 4, chỉ được phép import ở đúng hai nơi:
 * 1. `src/services/accounts.service.ts` (sau khi xác nhận vai trò Admin)
 * 2. `src/app/api/chat/_chatbot/session.ts` (quản lý phiên và lịch sử chat)
 */
export function createAdminClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured.');
  }

  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceRoleKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );
}
