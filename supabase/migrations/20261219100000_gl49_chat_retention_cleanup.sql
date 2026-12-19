-- GL-49 (S18): Cơ chế tự động xóa phiên trò chuyện quá hạn 30 ngày (BR18, CB03)
-- Tham chiếu: GL-61 FR11, BR18; GL-62 UC10 bước 7; GL-63 §4.10, §4.11, §6.4, §8.4 CB03.
-- Dựa vào chỉ mục `idx_chat_sessions_expires_at` và khóa ngoại
-- `chat_messages.session_id REFERENCES public.chat_sessions(id) ON DELETE CASCADE`.

BEGIN;

CREATE OR REPLACE FUNCTION public.purge_expired_chat_sessions(
  p_reference_time TIMESTAMPTZ DEFAULT now()
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted_count INTEGER;
BEGIN
  DELETE FROM public.chat_sessions
  WHERE expires_at <= COALESCE(p_reference_time, now());

  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  RETURN COALESCE(v_deleted_count, 0);
END;
$$;

REVOKE ALL
  ON FUNCTION public.purge_expired_chat_sessions(TIMESTAMPTZ)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
  ON FUNCTION public.purge_expired_chat_sessions(TIMESTAMPTZ)
  TO service_role;

-- Đăng ký lịch chạy tự động hàng ngày (02:00 Asia/Ho_Chi_Minh = 19:00 UTC) nếu `pg_cron` khả dụng.
-- Không làm lỗi migration trên môi trường không cài/chưa bật tiện ích `pg_cron`.
DO $$
DECLARE
  v_job_id BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL THEN
    SELECT jobid
    INTO v_job_id
    FROM cron.job
    WHERE jobname = 'purge-expired-chat-sessions'
    LIMIT 1;

    IF v_job_id IS NOT NULL THEN
      PERFORM cron.unschedule(v_job_id);
    END IF;

    PERFORM cron.schedule(
      'purge-expired-chat-sessions',
      '0 19 * * *',
      'SELECT public.purge_expired_chat_sessions();'
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Bo qua dang ky pg_cron tu dong: %', SQLERRM;
END;
$$;

COMMIT;
