-- GL-32 | T05 - Schema, constraints and migration
-- Global Link English Center
-- Apply to a new/empty Supabase project.
-- Scope: 12 core tables, PK/FK/UNIQUE/CHECK constraints and supporting indexes.
-- Views and business RPCs are intentionally handled in their own implementation tasks.

begin;

-- ---------------------------------------------------------------------------
-- 1. PROFILES
-- Internal application profile. Authentication identity is owned by Supabase Auth.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    full_name text not null,
    role text not null
        constraint profiles_role_check
        check (role in ('admin', 'academic', 'consultant', 'cashier')),
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. PROGRAMS
-- ---------------------------------------------------------------------------
create table if not exists public.programs (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    description text,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. COURSES
-- ---------------------------------------------------------------------------
create table if not exists public.courses (
    id uuid primary key default gen_random_uuid(),
    program_id uuid not null
        references public.programs(id) on delete restrict,
    name text not null,
    description text,
    level text,
    duration integer
        constraint courses_duration_positive_check
        check (duration is null or duration > 0),
    tuition_fee numeric(14,0) not null
        constraint courses_tuition_fee_nonnegative_check
        check (tuition_fee >= 0),
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. TEACHERS
-- Teachers are catalog records, not login accounts.
-- ---------------------------------------------------------------------------
create table if not exists public.teachers (
    id uuid primary key default gen_random_uuid(),
    full_name text not null,
    phone text,
    email text,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. CLASSES
-- ---------------------------------------------------------------------------
create table if not exists public.classes (
    id uuid primary key default gen_random_uuid(),
    course_id uuid not null
        references public.courses(id) on delete restrict,
    teacher_id uuid
        references public.teachers(id) on delete restrict,
    start_date date not null,
    max_students integer not null
        constraint classes_max_students_positive_check
        check (max_students > 0),
    schedule_description text,
    status text not null
        constraint classes_status_check
        check (status in (
            'Chuẩn bị',
            'Đang tuyển sinh',
            'Đang học',
            'Đã kết thúc',
            'Đã hủy'
        )),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint classes_open_enrollment_requires_teacher_check
        check (status <> 'Đang tuyển sinh' or teacher_id is not null)
);

-- ---------------------------------------------------------------------------
-- 6. STUDENTS
-- ---------------------------------------------------------------------------
create table if not exists public.students (
    id uuid primary key default gen_random_uuid(),
    student_code text not null,
    full_name text not null,
    date_of_birth date not null,
    phone text,
    email text,
    address text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint students_student_code_unique unique (student_code)
);

-- ---------------------------------------------------------------------------
-- 7. GUARDIANS
-- One student may have multiple guardians; each guardian belongs to one student.
-- ---------------------------------------------------------------------------
create table if not exists public.guardians (
    id uuid primary key default gen_random_uuid(),
    student_id uuid not null
        references public.students(id) on delete restrict,
    full_name text not null,
    relationship text not null,
    phone text not null,
    email text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 8. ENROLLMENTS
-- A student may enroll in a given class only once.
-- created_by is the internal consultant profile that created the enrollment.
-- ---------------------------------------------------------------------------
create table if not exists public.enrollments (
    id uuid primary key default gen_random_uuid(),
    student_id uuid not null
        references public.students(id) on delete restrict,
    class_id uuid not null
        references public.classes(id) on delete restrict,
    tuition_fee_applied numeric(14,0) not null
        constraint enrollments_tuition_fee_nonnegative_check
        check (tuition_fee_applied >= 0),
    discount_percent numeric(5,2) not null default 0
        constraint enrollments_discount_percent_check
        check (discount_percent >= 0 and discount_percent <= 50),
    amount_due numeric(14,0) not null
        constraint enrollments_amount_due_nonnegative_check
        check (amount_due >= 0),
    created_by uuid not null
        references public.profiles(id) on delete restrict,
    created_at timestamptz not null default now(),
    constraint enrollments_student_class_unique unique (student_id, class_id)
);

-- ---------------------------------------------------------------------------
-- 9. PAYMENTS
-- Receipts are append-only at the application/RPC and permission layers.
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
    id uuid primary key default gen_random_uuid(),
    enrollment_id uuid not null
        references public.enrollments(id) on delete restrict,
    amount numeric(14,0) not null
        constraint payments_amount_positive_check
        check (amount > 0),
    payment_method text not null,
    note text,
    received_at timestamptz not null default now(),
    created_by uuid not null
        references public.profiles(id) on delete restrict,
    created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 10. CHAT_SESSIONS
-- ---------------------------------------------------------------------------
create table if not exists public.chat_sessions (
    id uuid primary key default gen_random_uuid(),
    session_token text not null,
    started_at timestamptz not null default now(),
    last_message_at timestamptz,
    created_at timestamptz not null default now(),
    constraint chat_sessions_session_token_unique unique (session_token)
);

-- ---------------------------------------------------------------------------
-- 11. CHAT_MESSAGES
-- Deleting an expired session also deletes its messages.
-- ---------------------------------------------------------------------------
create table if not exists public.chat_messages (
    id uuid primary key default gen_random_uuid(),
    session_id uuid not null
        references public.chat_sessions(id) on delete cascade,
    role text not null
        constraint chat_messages_role_check
        check (role in ('user', 'assistant')),
    content text not null,
    created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 12. CONSULT_REQUESTS
-- ---------------------------------------------------------------------------
create table if not exists public.consult_requests (
    id uuid primary key default gen_random_uuid(),
    full_name text not null,
    phone text not null,
    email text,
    content text not null,
    status text not null default 'new'
        constraint consult_requests_status_check
        check (status in ('new', 'processing', 'completed', 'closed')),
    consent_to_contact boolean not null
        constraint consult_requests_consent_check
        check (consent_to_contact = true),
    processing_note text,
    processed_by uuid
        references public.profiles(id) on delete restrict,
    processed_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Supporting indexes for foreign keys and common lookups.
-- UNIQUE constraints above already create their own indexes.
-- ---------------------------------------------------------------------------
create index if not exists idx_courses_program_id
    on public.courses(program_id);

create index if not exists idx_classes_course_id
    on public.classes(course_id);

create index if not exists idx_classes_teacher_id
    on public.classes(teacher_id);

create index if not exists idx_classes_status_start_date
    on public.classes(status, start_date);

create index if not exists idx_guardians_student_id
    on public.guardians(student_id);

create index if not exists idx_enrollments_student_id
    on public.enrollments(student_id);

create index if not exists idx_enrollments_class_id
    on public.enrollments(class_id);

create index if not exists idx_enrollments_created_by
    on public.enrollments(created_by);

create index if not exists idx_payments_enrollment_id
    on public.payments(enrollment_id);

create index if not exists idx_payments_created_by
    on public.payments(created_by);

create index if not exists idx_chat_messages_session_id_created_at
    on public.chat_messages(session_id, created_at);

create index if not exists idx_chat_sessions_created_at
    on public.chat_sessions(created_at);

create index if not exists idx_consult_requests_status_created_at
    on public.consult_requests(status, created_at desc);

create index if not exists idx_consult_requests_processed_by
    on public.consult_requests(processed_by);

-- ---------------------------------------------------------------------------
-- Maintain updated_at consistently on tables that contain this column.
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists trg_programs_updated_at on public.programs;
create trigger trg_programs_updated_at
before update on public.programs
for each row execute function public.set_updated_at();

drop trigger if exists trg_courses_updated_at on public.courses;
create trigger trg_courses_updated_at
before update on public.courses
for each row execute function public.set_updated_at();

drop trigger if exists trg_teachers_updated_at on public.teachers;
create trigger trg_teachers_updated_at
before update on public.teachers
for each row execute function public.set_updated_at();

drop trigger if exists trg_classes_updated_at on public.classes;
create trigger trg_classes_updated_at
before update on public.classes
for each row execute function public.set_updated_at();

drop trigger if exists trg_students_updated_at on public.students;
create trigger trg_students_updated_at
before update on public.students
for each row execute function public.set_updated_at();

drop trigger if exists trg_guardians_updated_at on public.guardians;
create trigger trg_guardians_updated_at
before update on public.guardians
for each row execute function public.set_updated_at();

drop trigger if exists trg_consult_requests_updated_at on public.consult_requests;
create trigger trg_consult_requests_updated_at
before update on public.consult_requests
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Enforce append-only behavior for payment receipts at database level.
-- Updates and deletes must be rejected; corrections should use an approved
-- compensating/business process rather than changing an issued receipt.
-- ---------------------------------------------------------------------------
create or replace function public.prevent_payment_mutation()
returns trigger
language plpgsql
as $$
begin
    raise exception 'Payment receipts are append-only and cannot be updated or deleted.';
end;
$$;

drop trigger if exists trg_payments_append_only on public.payments;
create trigger trg_payments_append_only
before update or delete on public.payments
for each row execute function public.prevent_payment_mutation();

commit;

-- ---------------------------------------------------------------------------
-- Post-migration verification queries (run separately in Supabase SQL Editor):
-- ---------------------------------------------------------------------------
-- select table_name
-- from information_schema.tables
-- where table_schema = 'public'
--   and table_type = 'BASE TABLE'
-- order by table_name;
--
-- select conrelid::regclass as table_name, conname, contype
-- from pg_constraint
-- where connamespace = 'public'::regnamespace
-- order by conrelid::regclass::text, conname;
