-- GL-44 (S13): View công khai cho chatbot (`public_courses`, `public_open_classes`)
-- Tham chiếu: GL-63 §3.5, §5.4, §6.4, §7.3, §7.4; GL-61 FR11, BR14, BR15, NFR10; CB01, CB02.
-- Chạy sau 20261217105500_initial_schema.sql và 20261217120000_create_enrollment_rpc.sql.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. View công khai danh mục khóa học (`public_courses`)
-- Chỉ trả về các khóa học đang hoạt động thuộc chương trình đang hoạt động.
-- Không chứa dữ liệu nội bộ hay dữ liệu cá nhân.
-- ---------------------------------------------------------------------------
DROP VIEW IF EXISTS public.public_courses;

CREATE VIEW public.public_courses
WITH (security_barrier = true)
AS
SELECT
  co.id,
  co.code,
  co.name,
  pr.name AS program_name,
  co.level,
  co.duration_weeks,
  co.description,
  co.list_price
FROM public.courses AS co
JOIN public.programs AS pr
  ON pr.id = co.program_id
WHERE co.is_active = TRUE
  AND pr.is_active = TRUE;

-- ---------------------------------------------------------------------------
-- 2. View công khai các lớp đang tuyển sinh (`public_open_classes`)
-- Chỉ lấy lớp trạng thái 'enrolling' thuộc khóa học và chương trình đang hoạt động.
-- Chỉ đếm số lượt đăng ký để tính `remaining_seats`, không lộ danh tính học viên.
-- Giữ mặc định owner-invoked (security_invoker = false) kèm security_barrier = true
-- để vai trò `anon` đọc được tổng hợp chỗ trống mà không cần quyền SELECT trên bảng gốc.
-- ---------------------------------------------------------------------------
DROP VIEW IF EXISTS public.public_open_classes;

CREATE VIEW public.public_open_classes
WITH (security_barrier = true)
AS
SELECT
  cl.id AS class_id,
  cl.code,
  co.name AS course_name,
  cl.start_date,
  cl.schedule_text,
  cl.max_students,
  GREATEST(cl.max_students - COALESCE(enr.enrolled_count, 0), 0)::INTEGER AS remaining_seats,
  co.list_price
FROM public.classes AS cl
JOIN public.courses AS co
  ON co.id = cl.course_id
JOIN public.programs AS pr
  ON pr.id = co.program_id
LEFT JOIN (
  SELECT
    e.class_id,
    COUNT(*)::INTEGER AS enrolled_count
  FROM public.enrollments AS e
  GROUP BY e.class_id
) AS enr
  ON enr.class_id = cl.id
WHERE cl.status = 'enrolling'
  AND co.is_active = TRUE
  AND pr.is_active = TRUE;

-- ---------------------------------------------------------------------------
-- 3. Phân quyền truy cập công khai & khóa truy cập trực tiếp bảng gốc cho `anon`
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.public_courses FROM PUBLIC;
REVOKE ALL ON public.public_open_classes FROM PUBLIC;

GRANT SELECT ON public.public_courses TO anon, authenticated;
GRANT SELECT ON public.public_open_classes TO anon, authenticated;

-- Đảm bảo vai trò `anon` (chatbot / khách truy cập) không đọc/ghi trực tiếp
-- các bảng dữ liệu nội bộ (BR14, BR15, NFR10, CB01, CB02).
-- Không đụng quyền của `authenticated` (thuộc phạm vi RLS GL-30) và giữ nguyên
-- khả năng cấu hình INSERT cho `consult_requests` (thuộc GL-50).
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
  public.chat_messages
FROM anon;

REVOKE SELECT, UPDATE, DELETE, TRUNCATE ON TABLE public.consult_requests FROM anon;

COMMIT;
