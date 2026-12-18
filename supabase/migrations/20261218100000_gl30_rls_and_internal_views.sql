-- GL-30 (S02): Phân quyền RLS cho 12 bảng và 3 view nội bộ theo ma trận mục 2.2
-- Tham chiếu: GL-61 §2.2.2, NFR02, NFR03; GL-63 §3.5, §5.2–5.4, §6.8, §7.5, §8.4 (AU01–AU10, CB02).
-- Chạy sau 20261217130000_gl44_public_chatbot_views.sql.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Hàm trợ giúp kiểm tra vai trò từ profiles (tránh đệ quy RLS trên profiles)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.role
  FROM public.profiles AS p
  WHERE p.id = auth.uid()
    AND p.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_role(p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = auth.uid()
      AND p.is_active = TRUE
      AND p.role = ANY (p_roles)
  );
$$;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;

REVOKE ALL ON FUNCTION public.is_active_role(TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_role(TEXT[]) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Bật Row Level Security (RLS) trên toàn bộ 12 bảng chính
-- ---------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consult_requests ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 3. Phân quyền mức bảng tối thiểu (Defense-in-depth, giữ nguyên service_role)
-- ---------------------------------------------------------------------------

REVOKE ALL ON TABLE
  public.profiles,
  public.programs,
  public.courses,
  public.teachers,
  public.classes,
  public.students,
  public.guardians,
  public.enrollments,
  public.payments,
  public.chat_sessions,
  public.chat_messages,
  public.consult_requests
FROM anon;

GRANT INSERT ON TABLE public.consult_requests TO anon;

REVOKE ALL ON TABLE
  public.profiles,
  public.programs,
  public.courses,
  public.teachers,
  public.classes,
  public.students,
  public.guardians,
  public.enrollments,
  public.payments,
  public.chat_sessions,
  public.chat_messages,
  public.consult_requests
FROM authenticated;

GRANT SELECT ON TABLE
  public.profiles,
  public.enrollments,
  public.payments
TO authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE
  public.programs,
  public.courses,
  public.teachers,
  public.classes,
  public.students,
  public.guardians
TO authenticated;

GRANT SELECT, UPDATE ON TABLE
  public.consult_requests
TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Chính sách RLS theo từng bảng
-- ---------------------------------------------------------------------------

-- 4.1. profiles: Chỉ SELECT (chính mình hoặc Admin đang hoạt động); ghi qua Admin API (service_role)
DROP POLICY IF EXISTS profiles_select_self ON public.profiles;
CREATE POLICY profiles_select_self
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS profiles_select_admin ON public.profiles;
CREATE POLICY profiles_select_admin
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.is_active_role(ARRAY['admin']));

-- 4.2. programs: Học vụ (CRUD trừ xóa vật lý); Admin & Tư vấn (Xem)
DROP POLICY IF EXISTS programs_select_authorized ON public.programs;
CREATE POLICY programs_select_authorized
  ON public.programs
  FOR SELECT
  TO authenticated
  USING (public.is_active_role(ARRAY['admin', 'academic', 'advisor']));

DROP POLICY IF EXISTS programs_insert_academic ON public.programs;
CREATE POLICY programs_insert_academic
  ON public.programs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_role(ARRAY['academic']));

DROP POLICY IF EXISTS programs_update_academic ON public.programs;
CREATE POLICY programs_update_academic
  ON public.programs
  FOR UPDATE
  TO authenticated
  USING (public.is_active_role(ARRAY['academic']))
  WITH CHECK (public.is_active_role(ARRAY['academic']));

-- 4.3. courses: Học vụ (Tạo, Sửa, Xem); Admin & Tư vấn (Xem)
DROP POLICY IF EXISTS courses_select_authorized ON public.courses;
CREATE POLICY courses_select_authorized
  ON public.courses
  FOR SELECT
  TO authenticated
  USING (public.is_active_role(ARRAY['admin', 'academic', 'advisor']));

DROP POLICY IF EXISTS courses_insert_academic ON public.courses;
CREATE POLICY courses_insert_academic
  ON public.courses
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_role(ARRAY['academic']));

DROP POLICY IF EXISTS courses_update_academic ON public.courses;
CREATE POLICY courses_update_academic
  ON public.courses
  FOR UPDATE
  TO authenticated
  USING (public.is_active_role(ARRAY['academic']))
  WITH CHECK (public.is_active_role(ARRAY['academic']));

-- 4.4. teachers: Học vụ (Tạo, Sửa, Xem); Admin & Tư vấn (Xem)
DROP POLICY IF EXISTS teachers_select_authorized ON public.teachers;
CREATE POLICY teachers_select_authorized
  ON public.teachers
  FOR SELECT
  TO authenticated
  USING (public.is_active_role(ARRAY['admin', 'academic', 'advisor']));

DROP POLICY IF EXISTS teachers_insert_academic ON public.teachers;
CREATE POLICY teachers_insert_academic
  ON public.teachers
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_role(ARRAY['academic']));

DROP POLICY IF EXISTS teachers_update_academic ON public.teachers;
CREATE POLICY teachers_update_academic
  ON public.teachers
  FOR UPDATE
  TO authenticated
  USING (public.is_active_role(ARRAY['academic']))
  WITH CHECK (public.is_active_role(ARRAY['academic']));

-- 4.5. classes: Học vụ (Tạo, Sửa, Xem); Admin & Tư vấn (Xem)
DROP POLICY IF EXISTS classes_select_authorized ON public.classes;
CREATE POLICY classes_select_authorized
  ON public.classes
  FOR SELECT
  TO authenticated
  USING (public.is_active_role(ARRAY['admin', 'academic', 'advisor']));

DROP POLICY IF EXISTS classes_insert_academic ON public.classes;
CREATE POLICY classes_insert_academic
  ON public.classes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_role(ARRAY['academic'])
    AND (created_by IS NULL OR created_by = auth.uid())
  );

DROP POLICY IF EXISTS classes_update_academic ON public.classes;
CREATE POLICY classes_update_academic
  ON public.classes
  FOR UPDATE
  TO authenticated
  USING (public.is_active_role(ARRAY['academic']))
  WITH CHECK (public.is_active_role(ARRAY['academic']));

-- 4.6. students: Tư vấn (Tạo, Sửa, Xem); Học vụ (Xem); Thu ngân đọc qua view cashier_students
DROP POLICY IF EXISTS students_select_authorized ON public.students;
CREATE POLICY students_select_authorized
  ON public.students
  FOR SELECT
  TO authenticated
  USING (public.is_active_role(ARRAY['advisor', 'academic']));

DROP POLICY IF EXISTS students_insert_advisor ON public.students;
CREATE POLICY students_insert_advisor
  ON public.students
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_role(ARRAY['advisor'])
    AND (created_by IS NULL OR created_by = auth.uid())
  );

DROP POLICY IF EXISTS students_update_advisor ON public.students;
CREATE POLICY students_update_advisor
  ON public.students
  FOR UPDATE
  TO authenticated
  USING (public.is_active_role(ARRAY['advisor']))
  WITH CHECK (public.is_active_role(ARRAY['advisor']));

-- 4.7. guardians: Tư vấn (Tạo, Sửa, Xem); Học vụ (Xem); Admin, Thu ngân & Khách (Không)
DROP POLICY IF EXISTS guardians_select_authorized ON public.guardians;
CREATE POLICY guardians_select_authorized
  ON public.guardians
  FOR SELECT
  TO authenticated
  USING (public.is_active_role(ARRAY['advisor', 'academic']));

DROP POLICY IF EXISTS guardians_insert_advisor ON public.guardians;
CREATE POLICY guardians_insert_advisor
  ON public.guardians
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_role(ARRAY['advisor']));

DROP POLICY IF EXISTS guardians_update_advisor ON public.guardians;
CREATE POLICY guardians_update_advisor
  ON public.guardians
  FOR UPDATE
  TO authenticated
  USING (public.is_active_role(ARRAY['advisor']))
  WITH CHECK (public.is_active_role(ARRAY['advisor']));

-- 4.8. enrollments: Tư vấn, Học vụ, Thu ngân (Xem); ghi chỉ qua RPC create_enrollment
DROP POLICY IF EXISTS enrollments_select_authorized ON public.enrollments;
CREATE POLICY enrollments_select_authorized
  ON public.enrollments
  FOR SELECT
  TO authenticated
  USING (public.is_active_role(ARRAY['advisor', 'academic', 'cashier']));

-- 4.9. payments: Chỉ Thu ngân (Xem); ghi chỉ qua RPC create_payment (không sửa/xóa theo BR12)
DROP POLICY IF EXISTS payments_select_cashier ON public.payments;
CREATE POLICY payments_select_cashier
  ON public.payments
  FOR SELECT
  TO authenticated
  USING (public.is_active_role(ARRAY['cashier']));

-- 4.10 & 4.11. chat_sessions & chat_messages:
-- Không tạo policy cho anon/authenticated (mặc định từ chối); chỉ truy cập qua service_role.

-- 4.12. consult_requests: Khách gửi mới (consent = TRUE, status = 'new'); Tư vấn & Admin (Xem); chỉ Tư vấn (Cập nhật)
DROP POLICY IF EXISTS consult_requests_insert_guest ON public.consult_requests;
CREATE POLICY consult_requests_insert_guest
  ON public.consult_requests
  FOR INSERT
  TO anon
  WITH CHECK (
    consent = TRUE
    AND status = 'new'
    AND staff_note IS NULL
    AND handled_by IS NULL
    AND handled_at IS NULL
  );

DROP POLICY IF EXISTS consult_requests_select_authorized ON public.consult_requests;
CREATE POLICY consult_requests_select_authorized
  ON public.consult_requests
  FOR SELECT
  TO authenticated
  USING (public.is_active_role(ARRAY['advisor', 'admin']));

DROP POLICY IF EXISTS consult_requests_update_advisor ON public.consult_requests;
CREATE POLICY consult_requests_update_advisor
  ON public.consult_requests
  FOR UPDATE
  TO authenticated
  USING (public.is_active_role(ARRAY['advisor']))
  WITH CHECK (
    public.is_active_role(ARRAY['advisor'])
    AND (handled_by IS NULL OR handled_by = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 5. Ba view nội bộ (owner-invoked kèm security_barrier = true và kiểm tra vai trò)
-- Khớp 1-1 với CashierStudent, ClassSeat, EnrollmentBalance trong src/types/database.ts
-- ---------------------------------------------------------------------------

-- 5.1. cashier_students: Thu ngân chỉ xem mã, họ tên, điện thoại (NFR03)
DROP VIEW IF EXISTS public.cashier_students;

CREATE VIEW public.cashier_students
WITH (security_barrier = true)
AS
SELECT
  s.id,
  s.student_code,
  s.full_name,
  s.phone
FROM public.students AS s
WHERE public.is_active_role(ARRAY['cashier', 'advisor', 'academic']);

-- 5.2. class_seats: Tổng hợp sĩ số lớp cho Admin, Học vụ, Tư vấn
DROP VIEW IF EXISTS public.class_seats;

CREATE VIEW public.class_seats
WITH (security_barrier = true)
AS
SELECT
  cl.id AS class_id,
  cl.code,
  cl.course_id,
  cl.teacher_id,
  cl.start_date,
  cl.max_students,
  cl.schedule_text,
  cl.status,
  COALESCE(enr.enrolled_count, 0)::INTEGER AS enrolled_count,
  GREATEST(cl.max_students - COALESCE(enr.enrolled_count, 0), 0)::INTEGER AS remaining_seats
FROM public.classes AS cl
LEFT JOIN (
  SELECT
    e.class_id,
    COUNT(*)::INTEGER AS enrolled_count
  FROM public.enrollments AS e
  GROUP BY e.class_id
) AS enr
  ON enr.class_id = cl.id
WHERE public.is_active_role(ARRAY['admin', 'academic', 'advisor']);

-- 5.3. enrollment_balances: Tổng hợp công nợ theo từng đăng ký cho Thu ngân và Tư vấn (AU05)
DROP VIEW IF EXISTS public.enrollment_balances;

CREATE VIEW public.enrollment_balances
WITH (security_barrier = true)
AS
SELECT
  e.id AS enrollment_id,
  e.student_id,
  s.student_code,
  s.full_name AS student_name,
  e.class_id,
  cl.code AS class_code,
  co.name AS course_name,
  e.applied_fee,
  e.discount_percent,
  e.amount_due,
  COALESCE(pay.total_paid, 0)::NUMERIC(14, 0) AS total_paid,
  (e.amount_due - COALESCE(pay.total_paid, 0))::NUMERIC(14, 0) AS balance,
  e.created_at
FROM public.enrollments AS e
JOIN public.students AS s
  ON s.id = e.student_id
JOIN public.classes AS cl
  ON cl.id = e.class_id
JOIN public.courses AS co
  ON co.id = cl.course_id
LEFT JOIN (
  SELECT
    p.enrollment_id,
    SUM(p.amount)::NUMERIC(14, 0) AS total_paid
  FROM public.payments AS p
  GROUP BY p.enrollment_id
) AS pay
  ON pay.enrollment_id = e.id
WHERE public.is_active_role(ARRAY['cashier', 'advisor']);

REVOKE ALL ON public.cashier_students, public.class_seats, public.enrollment_balances FROM PUBLIC, anon;
GRANT SELECT ON public.cashier_students, public.class_seats, public.enrollment_balances TO authenticated;

COMMIT;
