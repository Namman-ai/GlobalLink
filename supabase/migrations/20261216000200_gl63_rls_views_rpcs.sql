-- GL-63 | Global Link English Center
-- RLS, views, business RPCs and chatbot retention
-- Migration: 20261216000200_gl63_rls_views_rpcs.sql
-- Target: Supabase test project global-link-t05-test
--
-- This migration records the security configuration implemented and reviewed
-- in the test project. Review on a disposable database before applying elsewhere.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. ROLE HELPER
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT p.role
    FROM public.profiles AS p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_role() FROM anon;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. ENABLE RLS ON ALL CORE TABLES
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

-- students is FORCE RLS because its access is mediated by restricted views
-- and SECURITY DEFINER functions with role-aware policies.
ALTER TABLE public.students FORCE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 3. RESET POLICIES CREATED BY THIS MIGRATION (IDEMPOTENT)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;

DROP POLICY IF EXISTS programs_select_by_role ON public.programs;
DROP POLICY IF EXISTS programs_insert_academic ON public.programs;
DROP POLICY IF EXISTS programs_update_academic ON public.programs;
DROP POLICY IF EXISTS programs_delete_academic ON public.programs;

DROP POLICY IF EXISTS courses_select_by_role ON public.courses;
DROP POLICY IF EXISTS courses_insert_academic ON public.courses;
DROP POLICY IF EXISTS courses_update_academic ON public.courses;
DROP POLICY IF EXISTS courses_delete_academic ON public.courses;

DROP POLICY IF EXISTS teachers_select_by_role ON public.teachers;
DROP POLICY IF EXISTS teachers_insert_academic ON public.teachers;
DROP POLICY IF EXISTS teachers_update_academic ON public.teachers;
DROP POLICY IF EXISTS teachers_delete_academic ON public.teachers;

DROP POLICY IF EXISTS classes_select_by_role ON public.classes;
DROP POLICY IF EXISTS classes_insert_academic ON public.classes;
DROP POLICY IF EXISTS classes_update_academic ON public.classes;
DROP POLICY IF EXISTS classes_delete_academic ON public.classes;

DROP POLICY IF EXISTS students_select_staff ON public.students;\nDROP POLICY IF EXISTS students_select_cashier ON public.students;
DROP POLICY IF EXISTS students_insert_consultant ON public.students;
DROP POLICY IF EXISTS students_update_consultant ON public.students;
DROP POLICY IF EXISTS students_delete_consultant ON public.students;

DROP POLICY IF EXISTS guardians_select_academic ON public.guardians;
DROP POLICY IF EXISTS guardians_consultant_all ON public.guardians;

DROP POLICY IF EXISTS enrollments_select_by_role ON public.enrollments;
DROP POLICY IF EXISTS enrollments_insert_consultant ON public.enrollments;
DROP POLICY IF EXISTS enrollments_update_consultant ON public.enrollments;
DROP POLICY IF EXISTS enrollments_delete_consultant ON public.enrollments;

DROP POLICY IF EXISTS payments_select_cashier ON public.payments;
DROP POLICY IF EXISTS payments_insert_cashier ON public.payments;

DROP POLICY IF EXISTS consult_requests_insert_guest ON public.consult_requests;
DROP POLICY IF EXISTS consult_requests_select_by_role ON public.consult_requests;
DROP POLICY IF EXISTS consult_requests_update_consultant ON public.consult_requests;

-- ---------------------------------------------------------------------------
-- 4. POLICIES
-- ---------------------------------------------------------------------------
CREATE POLICY profiles_select_own
ON public.profiles FOR SELECT TO authenticated
USING (id = (SELECT auth.uid()));

-- Programs, courses, teachers and classes:
-- Academic manages; academic/admin/consultant can read.
CREATE POLICY programs_select_by_role
ON public.programs FOR SELECT TO authenticated
USING ((SELECT public.current_user_role()) IN ('academic', 'admin', 'consultant'));
CREATE POLICY programs_insert_academic
ON public.programs FOR INSERT TO authenticated
WITH CHECK ((SELECT public.current_user_role()) = 'academic');
CREATE POLICY programs_update_academic
ON public.programs FOR UPDATE TO authenticated
USING ((SELECT public.current_user_role()) = 'academic')
WITH CHECK ((SELECT public.current_user_role()) = 'academic');
CREATE POLICY programs_delete_academic
ON public.programs FOR DELETE TO authenticated
USING ((SELECT public.current_user_role()) = 'academic');

CREATE POLICY courses_select_by_role
ON public.courses FOR SELECT TO authenticated
USING ((SELECT public.current_user_role()) IN ('academic', 'admin', 'consultant'));
CREATE POLICY courses_insert_academic
ON public.courses FOR INSERT TO authenticated
WITH CHECK ((SELECT public.current_user_role()) = 'academic');
CREATE POLICY courses_update_academic
ON public.courses FOR UPDATE TO authenticated
USING ((SELECT public.current_user_role()) = 'academic')
WITH CHECK ((SELECT public.current_user_role()) = 'academic');
CREATE POLICY courses_delete_academic
ON public.courses FOR DELETE TO authenticated
USING ((SELECT public.current_user_role()) = 'academic');

CREATE POLICY teachers_select_by_role
ON public.teachers FOR SELECT TO authenticated
USING ((SELECT public.current_user_role()) IN ('academic', 'admin', 'consultant'));
CREATE POLICY teachers_insert_academic
ON public.teachers FOR INSERT TO authenticated
WITH CHECK ((SELECT public.current_user_role()) = 'academic');
CREATE POLICY teachers_update_academic
ON public.teachers FOR UPDATE TO authenticated
USING ((SELECT public.current_user_role()) = 'academic')
WITH CHECK ((SELECT public.current_user_role()) = 'academic');
CREATE POLICY teachers_delete_academic
ON public.teachers FOR DELETE TO authenticated
USING ((SELECT public.current_user_role()) = 'academic');

CREATE POLICY classes_select_by_role
ON public.classes FOR SELECT TO authenticated
USING ((SELECT public.current_user_role()) IN ('academic', 'admin', 'consultant'));
CREATE POLICY classes_insert_academic
ON public.classes FOR INSERT TO authenticated
WITH CHECK ((SELECT public.current_user_role()) = 'academic');
CREATE POLICY classes_update_academic
ON public.classes FOR UPDATE TO authenticated
USING ((SELECT public.current_user_role()) = 'academic')
WITH CHECK ((SELECT public.current_user_role()) = 'academic');
CREATE POLICY classes_delete_academic
ON public.classes FOR DELETE TO authenticated
USING ((SELECT public.current_user_role()) = 'academic');

-- Students: base-table privileges are revoked; SECURITY DEFINER RPCs and
-- restricted views are the supported application access paths.
CREATE POLICY students_select_staff
ON public.students FOR SELECT TO public
USING ((SELECT public.current_user_role()) IN ('academic', 'consultant'));
-- Required by students_cashier_view. Direct base-table SELECT remains revoked.
CREATE POLICY students_select_cashier
ON public.students FOR SELECT TO public
USING ((SELECT public.current_user_role()) = 'cashier');
CREATE POLICY students_insert_consultant
ON public.students FOR INSERT TO public
WITH CHECK ((SELECT public.current_user_role()) = 'consultant');
CREATE POLICY students_update_consultant
ON public.students FOR UPDATE TO public
USING ((SELECT public.current_user_role()) = 'consultant')
WITH CHECK ((SELECT public.current_user_role()) = 'consultant');
CREATE POLICY students_delete_consultant
ON public.students FOR DELETE TO public
USING ((SELECT public.current_user_role()) = 'consultant');

-- Guardians: consultant manages; academic reads.
CREATE POLICY guardians_select_academic
ON public.guardians FOR SELECT TO authenticated
USING ((SELECT public.current_user_role()) = 'academic');
CREATE POLICY guardians_consultant_all
ON public.guardians FOR ALL TO authenticated
USING ((SELECT public.current_user_role()) = 'consultant')
WITH CHECK ((SELECT public.current_user_role()) = 'consultant');

-- Enrollments: consultant manages; academic and cashier read.
-- Writes are subsequently revoked at the GRANT layer and routed through RPC.
CREATE POLICY enrollments_select_by_role
ON public.enrollments FOR SELECT TO authenticated
USING ((SELECT public.current_user_role()) IN ('academic', 'consultant', 'cashier'));
CREATE POLICY enrollments_insert_consultant
ON public.enrollments FOR INSERT TO authenticated
WITH CHECK ((SELECT public.current_user_role()) = 'consultant');
CREATE POLICY enrollments_update_consultant
ON public.enrollments FOR UPDATE TO authenticated
USING ((SELECT public.current_user_role()) = 'consultant')
WITH CHECK ((SELECT public.current_user_role()) = 'consultant');
CREATE POLICY enrollments_delete_consultant
ON public.enrollments FOR DELETE TO authenticated
USING ((SELECT public.current_user_role()) = 'consultant');

-- Payments: cashier reads and creates; UPDATE/DELETE are not granted.
CREATE POLICY payments_select_cashier
ON public.payments FOR SELECT TO authenticated
USING ((SELECT public.current_user_role()) = 'cashier');
CREATE POLICY payments_insert_cashier
ON public.payments FOR INSERT TO authenticated
WITH CHECK ((SELECT public.current_user_role()) = 'cashier');

-- Consultation requests: guest submits; consultant processes; admin reads only.
CREATE POLICY consult_requests_insert_guest
ON public.consult_requests FOR INSERT TO anon
WITH CHECK (
    consent_to_contact = true
    AND status = 'new'
    AND processing_note IS NULL
    AND processed_by IS NULL
    AND processed_at IS NULL
);
CREATE POLICY consult_requests_select_by_role
ON public.consult_requests FOR SELECT TO authenticated
USING ((SELECT public.current_user_role()) IN ('consultant', 'admin'));
CREATE POLICY consult_requests_update_consultant
ON public.consult_requests FOR UPDATE TO authenticated
USING ((SELECT public.current_user_role()) = 'consultant')
WITH CHECK ((SELECT public.current_user_role()) = 'consultant');

-- Chat tables deliberately have no anon/authenticated table policies.
-- Chatbot API uses server-side access and must enforce retention.

-- ---------------------------------------------------------------------------
-- 5. TABLE PRIVILEGES
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.profiles FROM anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.programs, public.courses, public.teachers, public.classes
TO authenticated;
REVOKE ALL ON public.programs, public.courses, public.teachers, public.classes
FROM anon;
REVOKE TRUNCATE ON public.programs, public.courses, public.teachers, public.classes
FROM anon, authenticated;

REVOKE ALL ON public.students FROM anon, authenticated;
REVOKE TRUNCATE ON public.students FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.guardians TO authenticated;
REVOKE ALL ON public.guardians FROM anon;

GRANT SELECT ON public.enrollments TO authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.enrollments
FROM anon, authenticated;

GRANT SELECT ON public.payments TO authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.payments
FROM anon, authenticated;

REVOKE ALL ON public.chat_sessions, public.chat_messages FROM anon, authenticated;
REVOKE ALL ON public.consult_requests FROM anon, authenticated;

GRANT INSERT (full_name, phone, email, content, consent_to_contact)
ON public.consult_requests TO anon;
GRANT SELECT ON public.consult_requests TO authenticated;
GRANT UPDATE (status, processing_note, processed_by, processed_at)
ON public.consult_requests TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. STUDENT VIEWS
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.students_cashier_view
WITH (security_barrier = true)
AS
SELECT student_code, full_name, phone
FROM public.students
WHERE (SELECT public.current_user_role()) = 'cashier';

CREATE OR REPLACE VIEW public.students_staff_view
WITH (security_barrier = true)
AS
SELECT id, student_code, full_name, date_of_birth, phone, email, address,
       created_at, updated_at
FROM public.students
WHERE (SELECT public.current_user_role()) IN ('academic', 'consultant');

REVOKE ALL ON public.students_cashier_view FROM PUBLIC, anon;
REVOKE ALL ON public.students_staff_view FROM PUBLIC, anon;
GRANT SELECT ON public.students_cashier_view TO authenticated;
GRANT SELECT ON public.students_staff_view TO authenticated;

-- ---------------------------------------------------------------------------
-- 7. CHATBOT PUBLIC VIEWS
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.public_courses
WITH (security_barrier = true)
AS
SELECT id, name, description, level, duration, tuition_fee
FROM public.courses
WHERE is_active = true;

CREATE OR REPLACE VIEW public.public_open_classes
WITH (security_barrier = true)
AS
SELECT
    cl.id AS class_id,
    cl.course_id,
    co.name AS course_name,
    co.description AS course_description,
    co.level,
    co.duration,
    co.tuition_fee,
    cl.start_date,
    cl.schedule_description,
    cl.status
FROM public.classes AS cl
JOIN public.courses AS co ON co.id = cl.course_id
WHERE cl.status = 'Đang tuyển sinh'
  AND co.is_active = true;

REVOKE ALL ON public.public_courses FROM PUBLIC;
REVOKE ALL ON public.public_open_classes FROM PUBLIC;
GRANT SELECT ON public.public_courses TO anon, authenticated;
GRANT SELECT ON public.public_open_classes TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. INTERNAL ENROLLMENT BALANCE VIEW
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.enrollment_balances
WITH (security_barrier = true)
AS
SELECT
    e.id AS enrollment_id,
    s.student_code,
    s.full_name AS student_name,
    s.phone AS student_phone,
    co.name AS course_name,
    cl.start_date,
    e.tuition_fee_applied,
    e.discount_percent,
    e.amount_due,
    COALESCE(SUM(p.amount), 0) AS total_paid,
    e.amount_due - COALESCE(SUM(p.amount), 0) AS balance_due,
    e.created_at AS enrollment_date
FROM public.enrollments e
JOIN public.students s ON s.id = e.student_id
JOIN public.classes cl ON cl.id = e.class_id
JOIN public.courses co ON co.id = cl.course_id
LEFT JOIN public.payments p ON p.enrollment_id = e.id
WHERE (SELECT public.current_user_role()) IN ('consultant', 'cashier')
GROUP BY
    e.id, s.student_code, s.full_name, s.phone, co.name, cl.start_date,
    e.tuition_fee_applied, e.discount_percent, e.amount_due, e.created_at;

REVOKE ALL ON public.enrollment_balances FROM PUBLIC, anon;
GRANT SELECT ON public.enrollment_balances TO authenticated;

-- ---------------------------------------------------------------------------
-- 9. STUDENT RPC FUNCTIONS
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_student(
    p_student_code text,
    p_full_name text,
    p_date_of_birth date,
    p_phone text DEFAULT NULL,
    p_email text DEFAULT NULL,
    p_address text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_id uuid;
BEGIN
    IF (SELECT public.current_user_role()) IS DISTINCT FROM 'consultant' THEN
        RAISE EXCEPTION 'Không có quyền thực hiện thao tác này';
    END IF;

    INSERT INTO public.students (
        student_code, full_name, date_of_birth, phone, email, address
    )
    VALUES (
        p_student_code, p_full_name, p_date_of_birth, p_phone, p_email, p_address
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_student(
    p_id uuid,
    p_student_code text,
    p_full_name text,
    p_date_of_birth date,
    p_phone text,
    p_email text,
    p_address text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_count integer;
BEGIN
    IF (SELECT public.current_user_role()) IS DISTINCT FROM 'consultant' THEN
        RAISE EXCEPTION 'Không có quyền thực hiện thao tác này';
    END IF;

    UPDATE public.students
    SET student_code = p_student_code,
        full_name = p_full_name,
        date_of_birth = p_date_of_birth,
        phone = p_phone,
        email = p_email,
        address = p_address
    WHERE id = p_id;

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count = 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_student(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_count integer;
BEGIN
    IF (SELECT public.current_user_role()) IS DISTINCT FROM 'consultant' THEN
        RAISE EXCEPTION 'Không có quyền thực hiện thao tác này';
    END IF;

    DELETE FROM public.students WHERE id = p_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.create_student(text, text, date, text, text, text)
FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_student(uuid, text, text, date, text, text, text)
FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_student(uuid)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_student(text, text, date, text, text, text)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_student(uuid, text, text, date, text, text, text)
TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_student(uuid)
TO authenticated;

-- ---------------------------------------------------------------------------
-- 10. ENROLLMENT RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_enrollment(
    p_student_id uuid,
    p_class_id uuid,
    p_discount_percent numeric DEFAULT 0
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid;
    v_class_status text;
    v_max_students integer;
    v_course_id uuid;
    v_student_dob date;
    v_tuition_fee numeric(14,0);
    v_enrolled_count integer;
    v_amount_due numeric(14,0);
    v_enrollment_id uuid;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL
       OR public.current_user_role() IS DISTINCT FROM 'consultant' THEN
        RAISE EXCEPTION 'Không có quyền thực hiện đăng ký lớp học.';
    END IF;

    IF p_discount_percent IS NULL
       OR p_discount_percent < 0
       OR p_discount_percent > 50 THEN
        RAISE EXCEPTION 'Tỷ lệ giảm học phí phải từ 0 đến 50 phần trăm.';
    END IF;

    SELECT s.date_of_birth INTO v_student_dob
    FROM public.students AS s
    WHERE s.id = p_student_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy học viên.';
    END IF;

    SELECT c.status, c.max_students, c.course_id
    INTO v_class_status, v_max_students, v_course_id
    FROM public.classes AS c
    WHERE c.id = p_class_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy lớp học.';
    END IF;

    IF v_class_status IS DISTINCT FROM 'Đang tuyển sinh' THEN
        RAISE EXCEPTION 'Lớp học không ở trạng thái đang tuyển sinh.';
    END IF;

    SELECT COUNT(*)::integer INTO v_enrolled_count
    FROM public.enrollments AS e
    WHERE e.class_id = p_class_id;

    IF v_enrolled_count >= v_max_students THEN
        RAISE EXCEPTION 'Lớp học đã đủ sĩ số.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.enrollments AS e
        WHERE e.student_id = p_student_id AND e.class_id = p_class_id
    ) THEN
        RAISE EXCEPTION 'Học viên đã đăng ký lớp này.';
    END IF;

    IF v_student_dob > (CURRENT_DATE - INTERVAL '18 years')::date
       AND NOT EXISTS (
           SELECT 1 FROM public.guardians AS g
           WHERE g.student_id = p_student_id
       ) THEN
        RAISE EXCEPTION 'Học viên dưới 18 tuổi phải có ít nhất một người giám hộ.';
    END IF;

    SELECT co.tuition_fee INTO v_tuition_fee
    FROM public.courses AS co
    WHERE co.id = v_course_id AND co.is_active = true;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Khóa học không tồn tại hoặc không còn hoạt động.';
    END IF;

    v_amount_due := ROUND(v_tuition_fee * (1 - p_discount_percent / 100), 0);

    INSERT INTO public.enrollments (
        student_id, class_id, tuition_fee_applied, discount_percent,
        amount_due, created_by
    )
    VALUES (
        p_student_id, p_class_id, v_tuition_fee, p_discount_percent,
        v_amount_due, v_user_id
    )
    RETURNING id INTO v_enrollment_id;

    RETURN v_enrollment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_enrollment(uuid, uuid, numeric)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_enrollment(uuid, uuid, numeric)
TO authenticated;

-- ---------------------------------------------------------------------------
-- 11. PAYMENT RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_payment(
    p_enrollment_id uuid,
    p_amount numeric,
    p_payment_method text,
    p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid;
    v_amount_due numeric(14,0);
    v_total_paid numeric;
    v_balance_due numeric;
    v_payment_id uuid;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL
       OR public.current_user_role() IS DISTINCT FROM 'cashier' THEN
        RAISE EXCEPTION 'Không có quyền thực hiện nghiệp vụ thu tiền.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Số tiền thu phải lớn hơn 0.';
    END IF;

    IF p_payment_method IS NULL OR btrim(p_payment_method) = '' THEN
        RAISE EXCEPTION 'Phương thức thu không được để trống.';
    END IF;

    SELECT e.amount_due INTO v_amount_due
    FROM public.enrollments AS e
    WHERE e.id = p_enrollment_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy lượt đăng ký.';
    END IF;

    SELECT COALESCE(SUM(p.amount), 0) INTO v_total_paid
    FROM public.payments AS p
    WHERE p.enrollment_id = p_enrollment_id;

    v_balance_due := v_amount_due - v_total_paid;

    IF p_amount > v_balance_due THEN
        RAISE EXCEPTION
            'Số tiền thu vượt số còn nợ. Số còn nợ hiện tại: %.',
            v_balance_due;
    END IF;

    INSERT INTO public.payments (
        enrollment_id, amount, payment_method, note, created_by
    )
    VALUES (
        p_enrollment_id, p_amount, btrim(p_payment_method), p_note, v_user_id
    )
    RETURNING id INTO v_payment_id;

    RETURN v_payment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_payment(uuid, numeric, text, text)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_payment(uuid, numeric, text, text)
TO authenticated;

-- ---------------------------------------------------------------------------
-- 12. PAYMENT APPEND-ONLY TRIGGER FUNCTION
-- Existing trigger trg_payments_append_only is created by GL-32 migration.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_payment_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Payment receipts are append-only and cannot be updated or deleted.';
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_payment_mutation() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 13. CHAT RETENTION: delete messages older than 30 days, then expired sessions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_expired_chat_sessions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    deleted_messages integer := 0;
    deleted_sessions integer := 0;
BEGIN
    DELETE FROM public.chat_messages
    WHERE created_at < (now() - interval '30 days');
    GET DIAGNOSTICS deleted_messages = ROW_COUNT;

    DELETE FROM public.chat_sessions
    WHERE created_at < (now() - interval '30 days');
    GET DIAGNOSTICS deleted_sessions = ROW_COUNT;

    RETURN deleted_messages + deleted_sessions;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_chat_sessions() FROM PUBLIC, anon, authenticated;

-- pg_cron must be available on the target Supabase project.
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM cron.job
        WHERE jobname = 'cleanup-expired-chat-sessions'
    ) THEN
        PERFORM cron.unschedule('cleanup-expired-chat-sessions');
    END IF;
END;
$$;

SELECT cron.schedule(
    'cleanup-expired-chat-sessions',
    '0 3 * * *',
    $$SELECT public.cleanup_expired_chat_sessions();$$
);

COMMIT;
