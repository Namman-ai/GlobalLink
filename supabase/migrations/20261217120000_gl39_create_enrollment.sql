-- GL-39 | UC07 - Register a student in an enrolling class
-- Base schema: main @ 811c4a4b72068cc6d24a47d464c4c22e2b15d5cf
-- Uses the main-branch schema names and enum values:
-- profiles.role = advisor; classes.status = enrolling;
-- courses.list_price; enrollments.applied_fee.

BEGIN;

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
    v_user_role text;
    v_user_active boolean;
    v_student_dob date;
    v_class_status text;
    v_max_students integer;
    v_course_id uuid;
    v_list_price numeric(14, 0);
    v_discount_percent numeric(5, 2);
    v_enrolled_count integer;
    v_amount_due numeric(14, 0);
    v_enrollment_id uuid;
    v_today_vn date;
BEGIN
    -- The caller identity is always taken from the verified Supabase JWT.
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'ENROLLMENT_FORBIDDEN';
    END IF;

    SELECT p.role, p.is_active
      INTO v_user_role, v_user_active
      FROM public.profiles AS p
     WHERE p.id = v_user_id;

    IF NOT FOUND
       OR v_user_role IS DISTINCT FROM 'advisor'
       OR v_user_active IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'ENROLLMENT_FORBIDDEN';
    END IF;

    IF p_student_id IS NULL OR p_class_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'ENROLLMENT_INVALID_INPUT';
    END IF;

    IF p_discount_percent IS NULL
       OR p_discount_percent < 0
       OR p_discount_percent > 50 THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'INVALID_DISCOUNT_PERCENT';
    END IF;

    -- Normalize to the precision persisted by enrollments.discount_percent.
    -- The normalized value is also used for the amount_due calculation.
    v_discount_percent := ROUND(p_discount_percent, 2);

    SELECT s.date_of_birth
      INTO v_student_dob
      FROM public.students AS s
     WHERE s.id = p_student_id
     FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'STUDENT_NOT_FOUND';
    END IF;

    -- Lock the class row before checking capacity. Concurrent requests for the
    -- same class are serialized, so they cannot both claim the final seat.
    SELECT c.status, c.max_students, c.course_id
      INTO v_class_status, v_max_students, v_course_id
      FROM public.classes AS c
     WHERE c.id = p_class_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'CLASS_NOT_FOUND';
    END IF;

    IF v_class_status IS DISTINCT FROM 'enrolling' THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'CLASS_NOT_OPEN_FOR_ENROLLMENT';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM public.enrollments AS e
         WHERE e.student_id = p_student_id
           AND e.class_id = p_class_id
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'ENROLLMENT_DUPLICATE';
    END IF;

    SELECT COUNT(*)::integer
      INTO v_enrolled_count
      FROM public.enrollments AS e
     WHERE e.class_id = p_class_id;

    IF v_enrolled_count >= v_max_students THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'CLASS_FULL';
    END IF;

    -- Use Vietnam local date, matching the age rule used by the main schema.
    v_today_vn := (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;

    IF v_student_dob > (v_today_vn - INTERVAL '18 years')::date THEN
        -- Lock the active guardian row so it cannot be deactivated/deleted
        -- between validation and the enrollment insert.
        PERFORM 1
          FROM public.guardians AS g
         WHERE g.student_id = p_student_id
           AND g.is_active = TRUE
         LIMIT 1
         FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION USING
                ERRCODE = 'P0001',
                MESSAGE = 'GUARDIAN_REQUIRED';
        END IF;
    END IF;

    -- Stabilize the list price during this transaction; the copied applied_fee
    -- is the price effective at the time this enrollment is created.
    SELECT c.list_price
      INTO v_list_price
      FROM public.courses AS c
     WHERE c.id = v_course_id
       AND c.is_active = TRUE
     FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'COURSE_UNAVAILABLE';
    END IF;

    -- list_price is copied into applied_fee and remains fixed for this enrollment.
    v_amount_due := ROUND(
        (v_list_price * (100 - v_discount_percent)) / 100.0,
        0
    );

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
    RETURNING id INTO v_enrollment_id;

    RETURN v_enrollment_id;
END;
$$;

-- Registration writes must go through the guarded RPC, not direct table DML.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE
    ON TABLE public.enrollments
    FROM anon, authenticated;

REVOKE ALL
    ON FUNCTION public.create_enrollment(uuid, uuid, numeric)
    FROM PUBLIC, anon;

GRANT EXECUTE
    ON FUNCTION public.create_enrollment(uuid, uuid, numeric)
    TO authenticated;

COMMIT;
