-- GL-39 (S09.1): Hàm RPC create_enrollment và phân quyền ghi bảng enrollments
-- Tham chiếu: GL-63 §7.6, BR02, BR05-BR10, BR13

BEGIN;

CREATE OR REPLACE FUNCTION public.create_enrollment(
  p_student_id UUID,
  p_class_id UUID,
  p_discount_percent NUMERIC DEFAULT 0
)
RETURNS public.enrollments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_user_role TEXT;
  v_user_active BOOLEAN;
  v_discount_percent NUMERIC(5, 2);
  v_class_status TEXT;
  v_max_students INTEGER;
  v_course_id UUID;
  v_student_dob DATE;
  v_enrolled_count INTEGER;
  v_age INTEGER;
  v_list_price NUMERIC(14, 0);
  v_amount_due NUMERIC(14, 0);
  v_enrollment public.enrollments;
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
     OR v_user_role IS DISTINCT FROM 'advisor' THEN
    RAISE EXCEPTION 'FORBIDDEN'
      USING ERRCODE = 'P0001',
            DETAIL = 'ADVISOR_ROLE_REQUIRED';
  END IF;

  IF p_student_id IS NULL OR p_class_id IS NULL THEN
    RAISE EXCEPTION 'VALIDATION_ERROR'
      USING ERRCODE = 'P0001',
            DETAIL = 'STUDENT_AND_CLASS_REQUIRED';
  END IF;

  IF p_discount_percent IS NULL
     OR p_discount_percent < 0
     OR p_discount_percent > 50 THEN
    RAISE EXCEPTION 'INVALID_DISCOUNT'
      USING ERRCODE = 'P0001',
            DETAIL = 'DISCOUNT_OUT_OF_RANGE';
  END IF;

  v_discount_percent := ROUND(p_discount_percent, 2);

  -- Khóa dòng lớp trước để tuần tự hóa các yêu cầu đăng ký đồng thời (BR06 / TC12)
  SELECT c.status, c.max_students, c.course_id
  INTO v_class_status, v_max_students, v_course_id
  FROM public.classes AS c
  WHERE c.id = p_class_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND'
      USING ERRCODE = 'P0001',
            DETAIL = 'CLASS_NOT_FOUND';
  END IF;

  -- Khóa chia sẻ dòng học viên để tránh thay đổi ngày sinh trong giao dịch
  SELECT s.date_of_birth
  INTO v_student_dob
  FROM public.students AS s
  WHERE s.id = p_student_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND'
      USING ERRCODE = 'P0001',
            DETAIL = 'STUDENT_NOT_FOUND';
  END IF;

  -- BR05: Lớp chỉ nhận đăng ký khi ở trạng thái "Đang tuyển sinh"
  IF v_class_status IS DISTINCT FROM 'enrolling' THEN
    RAISE EXCEPTION 'CLASS_NOT_ENROLLING'
      USING ERRCODE = 'P0001';
  END IF;

  -- BR07: Một học viên không được đăng ký trùng một lớp
  IF EXISTS (
    SELECT 1
    FROM public.enrollments AS e
    WHERE e.student_id = p_student_id
      AND e.class_id = p_class_id
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_ENROLLMENT'
      USING ERRCODE = 'P0001';
  END IF;

  -- BR06: Số đăng ký không được vượt sĩ số tối đa của lớp
  SELECT COUNT(*)::INTEGER
  INTO v_enrolled_count
  FROM public.enrollments AS e
  WHERE e.class_id = p_class_id;

  IF v_enrolled_count >= v_max_students THEN
    RAISE EXCEPTION 'CLASS_FULL'
      USING ERRCODE = 'P0001';
  END IF;

  -- BR08: Học viên dưới 18 tuổi (tính theo ngày Việt Nam) phải có ít nhất một người giám hộ đang hoạt động
  v_age := EXTRACT(
    YEAR FROM age((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, v_student_dob)
  )::INTEGER;

  IF v_age < 18 THEN
    PERFORM 1
    FROM public.guardians AS g
    WHERE g.student_id = p_student_id
      AND g.is_active = TRUE
    LIMIT 1
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'GUARDIAN_REQUIRED'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  -- BR09: Lưu cố định học phí niêm yết hiện hành của khóa học tại thời điểm đăng ký
  SELECT cr.list_price
  INTO v_list_price
  FROM public.courses AS cr
  WHERE cr.id = v_course_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND'
      USING ERRCODE = 'P0001',
            DETAIL = 'COURSE_NOT_FOUND';
  END IF;

  -- Công thức mục 2.5.2 (SRS) & ràng buộc enrollments_amount_due_formula
  v_amount_due := ROUND((v_list_price * (100 - v_discount_percent)) / 100.0, 0);

  -- BR13: Ghi nhận đăng ký trong cùng một giao dịch
  INSERT INTO public.enrollments (
    student_id,
    class_id,
    applied_fee,
    discount_percent,
    amount_due,
    created_by
  )
  VALUES (
    p_student_id,
    p_class_id,
    v_list_price,
    v_discount_percent,
    v_amount_due,
    v_user_id
  )
  RETURNING * INTO v_enrollment;

  RETURN v_enrollment;
END;
$$;

-- Mọi thao tác ghi bảng enrollments phải đi qua RPC create_enrollment
REVOKE INSERT, UPDATE, DELETE, TRUNCATE
  ON TABLE public.enrollments
  FROM anon, authenticated;

REVOKE ALL
  ON FUNCTION public.create_enrollment(UUID, UUID, NUMERIC)
  FROM PUBLIC, anon;

GRANT EXECUTE
  ON FUNCTION public.create_enrollment(UUID, UUID, NUMERIC)
  TO authenticated;

COMMIT;
