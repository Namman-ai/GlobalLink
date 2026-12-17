-- GL-32 Initial Schema Migration (aligned 1-to-1 with src/types/database.ts)
-- Scope: 12 core tables, constraints, data-integrity triggers, and indexes.
-- Note: Views, business RPCs (create_enrollment, create_payment), and RLS policies
-- are intentionally excluded from this migration and deferred to dedicated migrations.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Utility Trigger Functions
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Core Tables (12 tables in dependency order)
-- ---------------------------------------------------------------------------

-- 2.1. profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL CHECK (char_length(btrim(full_name)) > 0),
  role TEXT NOT NULL CHECK (role IN ('admin', 'academic', 'advisor', 'cashier')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.2. programs
CREATE TABLE public.programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) > 0),
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.3. courses
CREATE TABLE public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE RESTRICT,
  code TEXT NOT NULL UNIQUE CHECK (char_length(btrim(code)) > 0),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) > 0),
  description TEXT,
  level TEXT NOT NULL CHECK (char_length(btrim(level)) > 0),
  duration_weeks INTEGER NOT NULL CHECK (duration_weeks > 0),
  list_price NUMERIC(14, 0) NOT NULL CHECK (list_price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.4. teachers
CREATE TABLE public.teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL CHECK (char_length(btrim(full_name)) > 0),
  phone TEXT,
  email TEXT,
  expertise TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.5. classes
CREATE TABLE public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (char_length(btrim(code)) > 0),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  teacher_id UUID REFERENCES public.teachers(id) ON DELETE RESTRICT,
  start_date DATE NOT NULL,
  max_students INTEGER NOT NULL CHECK (max_students > 0),
  schedule_text TEXT,
  status TEXT NOT NULL DEFAULT 'preparing' CHECK (
    status IN ('preparing', 'enrolling', 'in_progress', 'completed', 'cancelled')
  ),
  created_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT classes_teacher_required_when_active CHECK (
    status NOT IN ('enrolling', 'in_progress', 'completed') OR teacher_id IS NOT NULL
  )
);

-- 2.6. students
CREATE TABLE public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_code TEXT NOT NULL UNIQUE CHECK (char_length(btrim(student_code)) > 0),
  full_name TEXT NOT NULL CHECK (char_length(btrim(full_name)) > 0),
  date_of_birth DATE NOT NULL,
  phone TEXT,
  email TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.7. guardians
CREATE TABLE public.guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL CHECK (char_length(btrim(full_name)) > 0),
  relationship TEXT NOT NULL CHECK (char_length(btrim(relationship)) > 0),
  phone TEXT NOT NULL CHECK (char_length(btrim(phone)) > 0),
  email TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.8. enrollments
CREATE TABLE public.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  applied_fee NUMERIC(14, 0) NOT NULL CHECK (applied_fee >= 0),
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (
    discount_percent >= 0 AND discount_percent <= 50
  ),
  amount_due NUMERIC(14, 0) NOT NULL CHECK (amount_due >= 0),
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT enrollments_student_class_unique UNIQUE (student_id, class_id),
  CONSTRAINT enrollments_amount_due_formula CHECK (
    amount_due = ROUND((applied_fee * (100 - discount_percent)) / 100.0, 0)
  )
);

-- 2.9. payments
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES public.enrollments(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 0) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('cash', 'bank_transfer')),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.10. chat_sessions
CREATE TABLE public.chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '30 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chat_sessions_expires_after_created CHECK (expires_at > created_at)
);

-- 2.11. chat_messages
CREATE TABLE public.chat_messages (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('user', 'bot')),
  content TEXT NOT NULL CHECK (char_length(btrim(content)) > 0),
  outcome TEXT CHECK (
    outcome IS NULL OR outcome IN ('answered', 'no_data', 'out_of_scope', 'refused', 'fallback_error')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.12. consult_requests
CREATE TABLE public.consult_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL CHECK (char_length(btrim(full_name)) > 0),
  contact TEXT NOT NULL CHECK (char_length(btrim(contact)) > 0),
  content TEXT NOT NULL CHECK (char_length(btrim(content)) > 0),
  consent BOOLEAN NOT NULL CHECK (consent = TRUE),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'processing', 'done', 'closed')),
  staff_note TEXT,
  handled_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  handled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 3. Data-Integrity Triggers
-- ---------------------------------------------------------------------------

-- 3.1. Automatic updated_at maintenance
CREATE TRIGGER trg_profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_programs_set_updated_at
  BEFORE UPDATE ON public.programs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_courses_set_updated_at
  BEFORE UPDATE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_teachers_set_updated_at
  BEFORE UPDATE ON public.teachers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_classes_set_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_students_set_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_guardians_set_updated_at
  BEFORE UPDATE ON public.guardians
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_consult_requests_set_updated_at
  BEFORE UPDATE ON public.consult_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3.2. Enforce class status transitions, teacher requirement, and max_students floor
CREATE OR REPLACE FUNCTION public.enforce_class_status()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_enrolled_count INTEGER;
BEGIN
  IF NEW.status IN ('enrolling', 'in_progress', 'completed') AND NEW.teacher_id IS NULL THEN
    RAISE EXCEPTION 'TEACHER_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (
        (OLD.status = 'preparing' AND NEW.status IN ('enrolling', 'cancelled')) OR
        (OLD.status = 'enrolling' AND NEW.status IN ('in_progress', 'cancelled')) OR
        (OLD.status = 'in_progress' AND NEW.status = 'completed')
      ) THEN
        RAISE EXCEPTION 'INVALID_STATUS_TRANSITION' USING ERRCODE = 'P0001';
      END IF;

      IF OLD.status = 'enrolling' AND NEW.status = 'cancelled' THEN
        IF EXISTS (SELECT 1 FROM public.enrollments WHERE class_id = OLD.id) THEN
          RAISE EXCEPTION 'CLASS_HAS_ENROLLMENTS' USING ERRCODE = 'P0001';
        END IF;
      END IF;
    END IF;

    IF NEW.max_students < OLD.max_students THEN
      SELECT COUNT(*)::INTEGER
      INTO v_enrolled_count
      FROM public.enrollments
      WHERE class_id = NEW.id;

      IF NEW.max_students < v_enrolled_count THEN
        RAISE EXCEPTION 'MAX_STUDENTS_BELOW_ENROLLED' USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_classes_enforce_status
  BEFORE INSERT OR UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.enforce_class_status();

-- 3.3. Prevent payment update or deletion (BR12)
CREATE OR REPLACE FUNCTION public.prevent_payment_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'PAYMENT_IMMUTABLE'
    USING ERRCODE = 'P0001',
          DETAIL = 'Payments cannot be updated or deleted once created (BR12)';
END;
$$;

CREATE TRIGGER trg_payments_immutable
  BEFORE UPDATE OR DELETE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_payment_mutation();

-- 3.4. Prevent removing/deactivating last active guardian for enrolled minors (BR08)
CREATE OR REPLACE FUNCTION public.enforce_last_guardian_for_minor()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_dob DATE;
  v_age INTEGER;
BEGIN
  IF (TG_OP = 'DELETE' AND OLD.is_active = TRUE)
     OR (TG_OP = 'UPDATE' AND OLD.is_active = TRUE AND NEW.is_active = FALSE) THEN
    SELECT date_of_birth
    INTO v_dob
    FROM public.students
    WHERE id = OLD.student_id;

    IF v_dob IS NOT NULL THEN
      v_age := EXTRACT(
        YEAR FROM age((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, v_dob)
      )::INTEGER;

      IF v_age < 18 AND EXISTS (
        SELECT 1 FROM public.enrollments WHERE student_id = OLD.student_id
      ) THEN
        IF NOT EXISTS (
          SELECT 1
          FROM public.guardians
          WHERE student_id = OLD.student_id
            AND id <> OLD.id
            AND is_active = TRUE
        ) THEN
          RAISE EXCEPTION 'LAST_GUARDIAN_REQUIRED' USING ERRCODE = 'P0001';
        END IF;
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guardians_enforce_last_for_minor
  BEFORE UPDATE OR DELETE ON public.guardians
  FOR EACH ROW EXECUTE FUNCTION public.enforce_last_guardian_for_minor();

-- ---------------------------------------------------------------------------
-- 4. Indexes
-- ---------------------------------------------------------------------------

CREATE INDEX idx_courses_program_id ON public.courses (program_id);
CREATE INDEX idx_courses_is_active ON public.courses (is_active);

CREATE INDEX idx_classes_course_id ON public.classes (course_id);
CREATE INDEX idx_classes_teacher_id ON public.classes (teacher_id);
CREATE INDEX idx_classes_status ON public.classes (status);
CREATE INDEX idx_classes_created_by ON public.classes (created_by);

CREATE INDEX idx_students_created_by ON public.students (created_by);

CREATE INDEX idx_guardians_student_id ON public.guardians (student_id);

CREATE INDEX idx_enrollments_student_id ON public.enrollments (student_id);
CREATE INDEX idx_enrollments_class_id ON public.enrollments (class_id);
CREATE INDEX idx_enrollments_created_by ON public.enrollments (created_by);

CREATE INDEX idx_payments_enrollment_id ON public.payments (enrollment_id);
CREATE INDEX idx_payments_created_by ON public.payments (created_by);
CREATE INDEX idx_payments_paid_at ON public.payments (paid_at);

CREATE INDEX idx_chat_sessions_expires_at ON public.chat_sessions (expires_at);
CREATE INDEX idx_chat_messages_session_created ON public.chat_messages (session_id, created_at);

CREATE INDEX idx_consult_requests_status_created ON public.consult_requests (status, created_at DESC);
CREATE INDEX idx_consult_requests_handled_by ON public.consult_requests (handled_by);
