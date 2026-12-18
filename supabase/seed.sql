-- GL-52 (T08): Dữ liệu nền tảng cho `supabase db reset` (khớp `supabase/config.jsonc`).
-- Lưu ý: Tệp này chỉ nạp dữ liệu KHÔNG phụ thuộc `auth.users`:
--   - `programs`, `courses`, `teachers`
--   - `classes` (`created_by = NULL`), `students` (`created_by = NULL`), `guardians`
--   - `consult_requests` ở trạng thái `'new'` (`handled_by = NULL`)
-- Mọi UUID và giá trị khớp 1-1 với `scripts/seed-data.mjs`.
-- Sau khi reset DB, chạy `npm run seed` để tạo 4 tài khoản mẫu qua Supabase Auth Admin API
-- (`admin`, `academic`, `advisor`, `cashier`) và nạp đầy đủ `profiles`, `enrollments`,
-- `payments`, cùng các `consult_requests` đã xử lý.

BEGIN;

-- 1. Chương trình đào tạo (programs)
INSERT INTO public.programs (id, name, description, is_active)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'Tiếng Anh Giao tiếp', 'Phát triển phản xạ nghe nói và giao tiếp tự tin trong học tập, công việc hằng ngày.', TRUE),
  ('10000000-0000-4000-8000-000000000002', 'Tiếng Anh Thiếu nhi', 'Chương trình chuẩn Cambridge dành cho học sinh tiểu học, xây nền tảng phát âm và từ vựng.', TRUE),
  ('10000000-0000-4000-8000-000000000003', 'Luyện thi IELTS', 'Lộ trình luyện thi IELTS học thuật theo mục tiêu band điểm 5.0+ đến 6.5+.', TRUE),
  ('10000000-0000-4000-8000-000000000004', 'Luyện thi TOEIC', 'Ôn luyện trọng tâm kỹ năng nghe đọc và giải đề chuẩn cấu trúc TOEIC quốc tế.', TRUE),
  ('10000000-0000-4000-8000-000000000005', 'Tiếng Anh Thương mại (Ngừng tuyển)', 'Chương trình tạm ngừng tuyển sinh mới để kiểm chứng lọc view công khai.', FALSE)
ON CONFLICT (id) DO NOTHING;

-- 2. Khóa học (courses)
INSERT INTO public.courses (id, program_id, code, name, description, level, duration_weeks, list_price, is_active)
VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'COM-BEG', 'Tiếng Anh Giao tiếp Cơ bản', 'Củng cố phát âm chuẩn IPA và mẫu câu giao tiếp thông dụng cho người mới bắt đầu.', 'Beginner', 8, 3800000, TRUE),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'COM-INT', 'Tiếng Anh Giao tiếp Trung cấp', 'Thực hành thuyết trình, thảo luận tình huống công sở và mở rộng vốn từ vựng.', 'Intermediate', 10, 4500000, TRUE),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'KID-ST', 'Tiếng Anh Thiếu nhi Starters', 'Làm quen tiếng Anh qua trò chơi tương tác, bài hát và kể chuyện cho bé 6–8 tuổi.', 'Starters', 12, 3200000, TRUE),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', 'KID-MV', 'Tiếng Anh Thiếu nhi Movers', 'Phát triển 4 kỹ năng nghe nói đọc viết chuẩn Cambridge Movers cho bé 8–10 tuổi.', 'Movers', 12, 3600000, TRUE),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000003', 'IELTS-FND', 'IELTS Foundation 5.0+', 'Xây dựng nền tảng ngữ pháp học thuật, từ vựng theo chủ đề và chiến lược làm bài IELTS.', 'Foundation', 12, 6000000, TRUE),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000003', 'IELTS-65', 'IELTS Intensive 6.5+', 'Luyện đề chuyên sâu 4 kỹ năng, chấm chữa Writing/Speaking 1-1 đạt mục tiêu 6.5+.', 'Upper-Intermediate', 14, 8500000, TRUE),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000003', 'IELTS-LEGACY', 'IELTS Tổng quát (Ngừng mở mới)', 'Khóa học cũ đã có học viên đăng ký, chuyển trạng thái ngừng hoạt động theo BR03.', 'Intermediate', 10, 5500000, FALSE),
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000004', 'TOEIC-600', 'Luyện thi TOEIC 600+', 'Hệ thống hóa ngữ pháp trọng tâm và kỹ thuật nghe đọc đạt chuẩn đầu ra 600+.', 'Intermediate', 10, 4200000, TRUE),
  ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000004', 'TOEIC-750', 'Luyện thi TOEIC 750+', 'Tăng tốc giải đề nâng cao Part 5–7 và luyện nghe tốc độ cao cho mục tiêu 750+.', 'Upper-Intermediate', 12, 5200000, TRUE),
  ('20000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000005', 'BUS-PRO', 'Tiếng Anh Thương mại Chuyên sâu', 'Thuộc chương trình đã ngừng hoạt động nhằm kiểm chứng lọc view public_courses.', 'Upper-Intermediate', 10, 6500000, TRUE)
ON CONFLICT (id) DO NOTHING;

-- 3. Giáo viên danh mục (teachers)
INSERT INTO public.teachers (id, full_name, phone, email, expertise, is_active)
VALUES
  ('30000000-0000-4000-8000-000000000001', 'Nguyễn Minh Anh', '0901112201', 'minhanh.gv@globallink.edu.vn', 'IELTS Academic 8.5', TRUE),
  ('30000000-0000-4000-8000-000000000002', 'Trần Quốc Bảo', '0901112202', 'quocbao.gv@globallink.edu.vn', 'Giao tiếp & Phát âm', TRUE),
  ('30000000-0000-4000-8000-000000000003', 'Lê Thị Thu Hà', '0901112203', 'thuha.gv@globallink.edu.vn', 'Tiếng Anh Thiếu nhi - TESOL', TRUE),
  ('30000000-0000-4000-8000-000000000004', 'Phạm Đức Huy', '0901112204', 'duchuy.gv@globallink.edu.vn', 'Luyện thi TOEIC 4 kỹ năng', TRUE),
  ('30000000-0000-4000-8000-000000000005', 'Võ Ngọc Lan', '0901112205', 'ngoclan.gv@globallink.edu.vn', 'IELTS Writing & Speaking', TRUE),
  ('30000000-0000-4000-8000-000000000006', 'Hoàng Văn Tùng', '0901112206', 'vantung.gv@globallink.edu.vn', 'Tiếng Anh Thương mại', FALSE)
ON CONFLICT (id) DO NOTHING;

-- 4. Lớp học (classes) — giữ created_by = NULL vì tài khoản nội bộ được seed qua Auth Admin API
INSERT INTO public.classes (id, code, course_id, teacher_id, start_date, max_students, schedule_text, status, created_by)
VALUES
  ('40000000-0000-4000-8000-000000000001', 'IELTS-FND-K01', '20000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '2027-01-12', 12, 'Thứ 3 - Thứ 5 - Thứ 7 (18:30 - 20:00)', 'enrolling', NULL),
  ('40000000-0000-4000-8000-000000000002', 'COM-BEG-K01', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '2027-01-15', 10, 'Thứ 2 - Thứ 4 - Thứ 6 (18:00 - 19:30)', 'enrolling', NULL),
  ('40000000-0000-4000-8000-000000000003', 'KID-ST-K01', '20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003', '2027-01-18', 8, 'Thứ 7 - Chủ nhật (09:00 - 10:30)', 'enrolling', NULL),
  ('40000000-0000-4000-8000-000000000004', 'TOEIC-600-K01', '20000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000004', '2027-01-20', 2, 'Thứ 2 - Thứ 4 - Thứ 6 (19:30 - 21:00)', 'enrolling', NULL),
  ('40000000-0000-4000-8000-000000000005', 'IELTS-65-K01', '20000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000005', '2027-02-01', 2, 'Thứ 3 - Thứ 5 (19:00 - 21:00)', 'enrolling', NULL),
  ('40000000-0000-4000-8000-000000000006', 'TOEIC-750-K01', '20000000-0000-4000-8000-000000000009', NULL, '2027-02-15', 15, 'Thứ 3 - Thứ 5 - Thứ 7 (19:30 - 21:00)', 'preparing', NULL),
  ('40000000-0000-4000-8000-000000000007', 'COM-INT-K01', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', '2026-11-02', 12, 'Thứ 2 - Thứ 4 (18:30 - 20:00)', 'in_progress', NULL),
  ('40000000-0000-4000-8000-000000000008', 'IELTS-LEG-K00', '20000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000001', '2026-08-03', 10, 'Thứ 3 - Thứ 5 (18:00 - 20:00)', 'completed', NULL),
  ('40000000-0000-4000-8000-000000000009', 'KID-MV-K00', '20000000-0000-4000-8000-000000000004', NULL, '2027-01-25', 10, 'Thứ 7 - Chủ nhật (14:00 - 15:30)', 'cancelled', NULL)
ON CONFLICT (id) DO NOTHING;

-- 5. Học viên (students) — giữ created_by = NULL trước khi chạy `npm run seed`
INSERT INTO public.students (id, student_code, full_name, date_of_birth, phone, email, created_by)
VALUES
  ('50000000-0000-4000-8000-000000000001', 'HV-2026-001', 'Nguyễn Văn An', '2001-05-14', '0912345001', 'an.nguyen01@example.com', NULL),
  ('50000000-0000-4000-8000-000000000002', 'HV-2026-002', 'Trần Thị Bình', '1999-11-22', '0912345002', 'binh.tran02@example.com', NULL),
  ('50000000-0000-4000-8000-000000000003', 'HV-2026-003', 'Lê Hoàng Cường', '2003-03-08', '0912345003', 'cuong.le03@example.com', NULL),
  ('50000000-0000-4000-8000-000000000004', 'HV-2026-004', 'Phạm Minh Dung', '1998-09-30', '0912345004', 'dung.pham04@example.com', NULL),
  ('50000000-0000-4000-8000-000000000005', 'HV-2026-005', 'Võ Gia Em', '2015-06-18', '0912345005', NULL, NULL),
  ('50000000-0000-4000-8000-000000000006', 'HV-2026-006', 'Đặng Ngọc Hân', '2014-08-25', '0912345006', NULL, NULL),
  ('50000000-0000-4000-8000-000000000007', 'HV-2026-007', 'Bùi Quốc Khánh', '2016-02-11', '0912345007', NULL, NULL),
  ('50000000-0000-4000-8000-000000000008', 'HV-2026-008', 'Ngô Thanh Lâm', '2002-12-03', '0912345008', 'lam.ngo08@example.com', NULL),
  ('50000000-0000-4000-8000-000000000009', 'HV-2026-009', 'Đỗ Hải My', '2000-07-19', '0912345009', 'my.do09@example.com', NULL),
  ('50000000-0000-4000-8000-000000000010', 'HV-2026-010', 'Hồ Thị Phương', '2004-04-28', '0912345010', 'phuong.ho10@example.com', NULL)
ON CONFLICT (id) DO NOTHING;

-- 6. Phụ huynh / Người giám hộ (guardians)
INSERT INTO public.guardians (id, student_id, full_name, relationship, phone, email, is_active)
VALUES
  ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000005', 'Nguyễn Thị Mai', 'Mẹ', '0988111001', 'mai.phuhuynh@example.com', TRUE),
  ('60000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000005', 'Võ Văn Hùng', 'Cha', '0988111002', 'hung.phuhuynh@example.com', TRUE),
  ('60000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000006', 'Đặng Thị Hương', 'Mẹ', '0988111003', 'huong.phuhuynh@example.com', TRUE),
  ('60000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000006', 'Đặng Văn Long', 'Bác', '0988111004', NULL, FALSE)
ON CONFLICT (id) DO NOTHING;

-- 7. Yêu cầu tư vấn ở trạng thái 'new' (consult_requests)
INSERT INTO public.consult_requests (id, full_name, contact, content, consent, status, staff_note, handled_by, handled_at)
VALUES
  ('90000000-0000-4000-8000-000000000001', 'Trần Minh Khôi', '0938123456', 'Mình muốn hỏi lịch khai giảng và học phí lớp IELTS Foundation buổi tối.', TRUE, 'new', NULL, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

COMMIT;
