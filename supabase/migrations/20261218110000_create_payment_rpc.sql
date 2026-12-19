-- GL-41 (S11.1): Hàm RPC create_payment và phân quyền ghi bảng payments
-- Tham chiếu: GL-61 FR09, BR02, BR11–BR13, §2.5.2; GL-62 UC08; GL-63 §4.9, §5.4, §6.6, §7.7, §8.3, §8.4

BEGIN;

CREATE OR REPLACE FUNCTION public.create_payment(
  p_enrollment_id UUID,
  p_amount NUMERIC,
  p_method TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS public.payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_user_role TEXT;
  v_user_active BOOLEAN;
  v_amount NUMERIC(14, 0);
  v_method TEXT;
  v_note TEXT;
  v_amount_due NUMERIC(14, 0);
  v_total_paid NUMERIC(14, 0);
  v_balance NUMERIC(14, 0);
  v_payment public.payments;
BEGIN
  -- Xác định người gọi từ ngữ cảnh xác thực Supabase JWT
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED'
      USING ERRCODE = 'P0001',
            DETAIL = 'AUTH_REQUIRED';
  END IF;

  SELECT p.role, p.is_active
  INTO v_user_role, v_user_active
  FROM public.profiles AS p
  WHERE p.id = v_user_id;

  IF NOT FOUND
     OR v_user_active IS DISTINCT FROM TRUE
     OR v_user_role IS DISTINCT FROM 'cashier' THEN
    RAISE EXCEPTION 'FORBIDDEN'
      USING ERRCODE = 'P0001',
            DETAIL = 'CASHIER_ROLE_REQUIRED';
  END IF;

  IF p_enrollment_id IS NULL THEN
    RAISE EXCEPTION 'VALIDATION_ERROR'
      USING ERRCODE = 'P0001',
            DETAIL = 'ENROLLMENT_REQUIRED';
  END IF;

  IF p_amount IS NULL
     OR p_amount <= 0
     OR p_amount <> TRUNC(p_amount)
     OR p_amount > 99999999999999 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT'
      USING ERRCODE = 'P0001',
            DETAIL = 'AMOUNT_MUST_BE_POSITIVE_INTEGER';
  END IF;

  v_amount := p_amount::NUMERIC(14, 0);
  v_method := btrim(COALESCE(p_method, ''));

  IF v_method NOT IN ('cash', 'bank_transfer') THEN
    RAISE EXCEPTION 'VALIDATION_ERROR'
      USING ERRCODE = 'P0001',
            DETAIL = 'INVALID_PAYMENT_METHOD';
  END IF;

  v_note := NULLIF(btrim(COALESCE(p_note, '')), '');

  IF v_note IS NOT NULL AND char_length(v_note) > 500 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR'
      USING ERRCODE = 'P0001',
            DETAIL = 'NOTE_TOO_LONG';
  END IF;

  -- Khóa dòng đăng ký để tuần tự hóa các yêu cầu thu tiền đồng thời (BR11, UC08 E3, PM04, PM07)
  SELECT e.amount_due
  INTO v_amount_due
  FROM public.enrollments AS e
  WHERE e.id = p_enrollment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND'
      USING ERRCODE = 'P0001',
            DETAIL = 'ENROLLMENT_NOT_FOUND';
  END IF;

  -- Tính tổng đã thu và số còn nợ dưới khóa dòng (SRS §2.5.2)
  SELECT COALESCE(SUM(p.amount), 0)::NUMERIC(14, 0)
  INTO v_total_paid
  FROM public.payments AS p
  WHERE p.enrollment_id = p_enrollment_id;

  v_balance := v_amount_due - v_total_paid;

  IF v_balance <= 0 OR v_amount > v_balance THEN
    RAISE EXCEPTION 'AMOUNT_EXCEEDS_BALANCE'
      USING ERRCODE = 'P0001',
            DETAIL = format('CURRENT_BALANCE=%s', GREATEST(v_balance, 0));
  END IF;

  -- BR12 & BR13: Ghi phiếu thu mới trong cùng một giao dịch; không hỗ trợ sửa hoặc xóa
  INSERT INTO public.payments (
    enrollment_id,
    amount,
    method,
    paid_at,
    note,
    created_by
  )
  VALUES (
    p_enrollment_id,
    v_amount,
    v_method,
    now(),
    v_note,
    v_user_id
  )
  RETURNING * INTO v_payment;

  RETURN v_payment;
END;
$$;

-- Mọi thao tác ghi bảng payments phải đi qua RPC create_payment
REVOKE INSERT, UPDATE, DELETE, TRUNCATE
  ON TABLE public.payments
  FROM anon, authenticated;

REVOKE ALL
  ON FUNCTION public.create_payment(UUID, NUMERIC, TEXT, TEXT)
  FROM PUBLIC, anon;

GRANT EXECUTE
  ON FUNCTION public.create_payment(UUID, NUMERIC, TEXT, TEXT)
  TO authenticated;

COMMIT;
