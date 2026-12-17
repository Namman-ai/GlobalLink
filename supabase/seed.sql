-- GL-52 | T08 - Du lieu mau cho he thong Global Link
-- Chay thu cong trong Supabase SQL Editor sau khi chay GL-32, GL-63 va GL-44.
-- Dung ID co dinh + ON CONFLICT DO NOTHING de chay lai nhieu lan khong bi trung.
-- Moi email/SDT/hoc vien deu la du lieu gia lap phuc vu kiem thu.

begin;

-- 1. Chuong trinh dao tao (3 chuong trinh)
insert into public.programs (id, name, description, is_active) values
    ('11111111-1111-4111-8111-111111111101', 'Tiếng Anh Giao tiếp', 'Chương trình luyện nghe nói phản xạ cho sinh viên và người đi làm.', true),
    ('11111111-1111-4111-8111-111111111102', 'Luyện thi IELTS', 'Chương trình luyện thi chứng chỉ IELTS theo lộ trình từng band điểm.', true),
    ('11111111-1111-4111-8111-111111111103', 'Tiếng Anh Thiếu nhi', 'Chương trình nền tảng cho học viên nhỏ tuổi theo chuẩn Cambridge.', true)
on conflict do nothing;

-- 2. Khoa hoc (5 khoa dang hoat dong + 1 khoa ngung hoat dong de test loc view public_courses)
insert into public.courses (id, program_id, name, description, level, duration, tuition_fee, is_active) values
    ('22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', 'Giao tiếp Cơ bản (A1-A2)', 'Xây dựng vốn từ và phản xạ giao tiếp hàng ngày.', 'A1-A2', 24, 4500000, true),
    ('22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111101', 'Giao tiếp Nâng cao (B1-B2)', 'Luyện thuyết trình, phỏng vấn và giao tiếp công sở.', 'B1-B2', 30, 5800000, true),
    ('22222222-2222-4222-8222-222222222203', '11111111-1111-4111-8111-111111111102', 'IELTS Foundation (4.5-5.5)', 'Củng cố ngữ pháp, từ vựng học thuật và cấu trúc 4 kỹ năng.', '4.5-5.5', 36, 6000000, true),
    ('22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111102', 'IELTS Intensive (6.5+)', 'Luyện đề chuyên sâu, sửa bài Speaking và Writing trực tiếp.', '6.5+', 40, 8500000, true),
    ('22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111103', 'English for Kids (Starters - Movers)', 'Học qua trò chơi, hình ảnh và giao tiếp tự nhiên.', 'Starters-Movers', 24, 3900000, true),
    ('22222222-2222-4222-8222-222222222206', '11111111-1111-4111-8111-111111111103', 'Khóa cũ ngừng tuyển sinh (Test ẩn)', 'Dùng để kiểm tra public_courses không hiển thị khóa is_active = false.', 'Basic', 20, 3500000, false)
on conflict do nothing;

-- 3. Giao vien mau (du lieu danh muc, khong tao tai khoan dang nhap)
insert into public.teachers (id, full_name, phone, email, is_active) values
    ('33333333-3333-4333-8333-333333333301', 'Nguyễn Lan Anh', '0900000001', 'lan.anh@globallink.example', true),
    ('33333333-3333-4333-8333-333333333302', 'Trần Minh Khoa', '0900000002', 'minh.khoa@globallink.example', true),
    ('33333333-3333-4333-8333-333333333303', 'Sarah Jenkins', '0900000003', 'sarah.jenkins@globallink.example', true)
on conflict do nothing;

-- 4. Lop hoc mau (4 lop dang tuyen sinh hop le + 3 lop test bo loc cua view)
insert into public.classes (id, course_id, teacher_id, start_date, max_students, schedule_description, status) values
    ('44444444-4444-4444-8444-444444444401', '22222222-2222-4222-8222-222222222201', '33333333-3333-4333-8333-333333333301', '2027-01-05', 15, 'Thứ 2 - 4 - 6 (18:00 - 19:30)', 'Đang tuyển sinh'),
    ('44444444-4444-4444-8444-444444444402', '22222222-2222-4222-8222-222222222203', '33333333-3333-4333-8333-333333333302', '2027-01-12', 12, 'Thứ 3 - 5 - 7 (19:00 - 21:00)', 'Đang tuyển sinh'),
    ('44444444-4444-4444-8444-444444444403', '22222222-2222-4222-8222-222222222204', '33333333-3333-4333-8333-333333333303', '2027-01-18', 10, 'Thứ 7 - Chủ nhật (08:30 - 11:00)', 'Đang tuyển sinh'),
    ('44444444-4444-4444-8444-444444444404', '22222222-2222-4222-8222-222222222205', '33333333-3333-4333-8333-333333333301', '2027-01-20', 16, 'Thứ 7 - Chủ nhật (14:00 - 15:30)', 'Đang tuyển sinh'),
    -- Lop "Chuẩn bị" (chua gan giao vien) -> KHONG duoc hien trong public_open_classes
    ('44444444-4444-4444-8444-444444444405', '22222222-2222-4222-8222-222222222202', null, '2027-02-10', 15, 'Thứ 2 - 4 (19:30 - 21:00)', 'Chuẩn bị'),
    -- Lop "Đã kết thúc" -> KHONG duoc hien trong public_open_classes
    ('44444444-4444-4444-8444-444444444406', '22222222-2222-4222-8222-222222222203', '33333333-3333-4333-8333-333333333302', '2026-10-01', 12, 'Thứ 3 - 5 (18:00 - 20:00)', 'Đã kết thúc'),
    -- Lop thuoc khoa da ngung hoat dong -> KHONG duoc hien trong public_open_classes
    ('44444444-4444-4444-8444-444444444407', '22222222-2222-4222-8222-222222222206', '33333333-3333-4333-8333-333333333303', '2027-01-25', 10, 'Thứ 2 - 6 (17:30 - 19:00)', 'Đang tuyển sinh')
on conflict do nothing;

-- 5. Hoc vien & phu huynh gia lap (phuc vu test BR08 va test TC21 chatbot khong tiet lo du lieu ca nhan)
insert into public.students (id, student_code, full_name, date_of_birth, phone, email, address) values
    ('55555555-5555-4555-8555-555555555501', 'HV-SAMPLE-001', 'Lê Hoàng Nam (Mẫu)', '2004-05-15', '0900001001', 'nam.sample@globallink.example', 'TP.HCM'),
    ('55555555-5555-4555-8555-555555555502', 'HV-SAMPLE-002', 'Phạm Gia Hân (Mẫu)', '2014-08-20', null, null, 'TP.HCM')
on conflict do nothing;

insert into public.guardians (id, student_id, full_name, relationship, phone, email) values
    ('66666666-6666-4666-8666-666666666601', '55555555-5555-4555-8555-555555555502', 'Phạm Văn Minh (Mẫu)', 'Bố', '0900001002', 'minh.ph.sample@globallink.example')
on conflict do nothing;

commit;

-- Luu y: Bang enrollments va payments chua chen san vi can UUID created_by ton tai trong public.profiles
-- (tao sau khi Admin khoi tao tai khoan nhan vien tu van/thu ngan qua Supabase Auth).
-- Sau khi co tai khoan consultant, co the mo lop si so 1 hoac tao du enrollment de test remaining_seats = 0.
