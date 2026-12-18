/**
 * Dữ liệu mẫu chuẩn cho Global Link (GL-52 / T08).
 * Thuần túy (không side-effect), dùng chung cho `scripts/seed.mjs`,
 * đối chiếu `supabase/seed.sql` và kiểm thử tự động.
 */

export const DEFAULT_SEED_PASSWORD = 'GlobalLink@2026';

/**
 * @typedef {'admin' | 'academic' | 'advisor' | 'cashier'} SeedRole
 * @typedef {'preparing' | 'enrolling' | 'in_progress' | 'completed' | 'cancelled'} SeedClassStatus
 * @typedef {'cash' | 'bank_transfer'} SeedPaymentMethod
 * @typedef {'new' | 'processing' | 'done' | 'closed'} SeedConsultStatus
 *
 * @typedef {{
 *   key: SeedRole;
 *   email: string;
 *   fullName: string;
 *   role: SeedRole;
 *   isActive: boolean;
 * }} SeedAccount
 *
 * @typedef {{
 *   id: string;
 *   name: string;
 *   description: string;
 *   is_active: boolean;
 * }} SeedProgram
 *
 * @typedef {{
 *   id: string;
 *   program_id: string;
 *   code: string;
 *   name: string;
 *   description: string;
 *   level: string;
 *   duration_weeks: number;
 *   list_price: number;
 *   is_active: boolean;
 * }} SeedCourse
 *
 * @typedef {{
 *   id: string;
 *   full_name: string;
 *   phone: string;
 *   email: string;
 *   expertise: string;
 *   is_active: boolean;
 * }} SeedTeacher
 *
 * @typedef {{
 *   id: string;
 *   code: string;
 *   course_id: string;
 *   teacher_id: string | null;
 *   start_date: string;
 *   max_students: number;
 *   schedule_text: string;
 *   status: SeedClassStatus;
 * }} SeedClass
 *
 * @typedef {{
 *   id: string;
 *   student_code: string;
 *   full_name: string;
 *   date_of_birth: string;
 *   phone: string;
 *   email: string | null;
 * }} SeedStudent
 *
 * @typedef {{
 *   id: string;
 *   student_id: string;
 *   full_name: string;
 *   relationship: string;
 *   phone: string;
 *   email: string | null;
 *   is_active: boolean;
 * }} SeedGuardian
 *
 * @typedef {{
 *   id: string;
 *   student_id: string;
 *   class_id: string;
 *   applied_fee: number;
 *   discount_percent: number;
 *   amount_due: number;
 *   created_at: string;
 * }} SeedEnrollment
 *
 * @typedef {{
 *   id: string;
 *   enrollment_id: string;
 *   amount: number;
 *   method: SeedPaymentMethod;
 *   paid_at: string;
 *   note: string;
 * }} SeedPayment
 *
 * @typedef {{
 *   id: string;
 *   full_name: string;
 *   contact: string;
 *   content: string;
 *   consent: true;
 *   status: SeedConsultStatus;
 *   staff_note: string | null;
 *   handled_at: string | null;
 * }} SeedConsultRequest
 */

/** @type {readonly SeedAccount[]} */
export const SEED_ACCOUNTS = [
  {
    key: 'admin',
    email: 'admin@globallink.edu.vn',
    fullName: 'Nguyễn Quản Trị',
    role: 'admin',
    isActive: true,
  },
  {
    key: 'academic',
    email: 'academic@globallink.edu.vn',
    fullName: 'Trần Học Vụ',
    role: 'academic',
    isActive: true,
  },
  {
    key: 'advisor',
    email: 'advisor@globallink.edu.vn',
    fullName: 'Lê Tư Vấn',
    role: 'advisor',
    isActive: true,
  },
  {
    key: 'cashier',
    email: 'cashier@globallink.edu.vn',
    fullName: 'Phạm Thu Ngân',
    role: 'cashier',
    isActive: true,
  },
];

export const SEED_IDS = {
  programs: {
    comm: '10000000-0000-4000-8000-000000000001',
    kids: '10000000-0000-4000-8000-000000000002',
    ielts: '10000000-0000-4000-8000-000000000003',
    toeic: '10000000-0000-4000-8000-000000000004',
    businessInactive: '10000000-0000-4000-8000-000000000005',
  },
  courses: {
    comBeg: '20000000-0000-4000-8000-000000000001',
    comInt: '20000000-0000-4000-8000-000000000002',
    kidSt: '20000000-0000-4000-8000-000000000003',
    kidMv: '20000000-0000-4000-8000-000000000004',
    ieltsFnd: '20000000-0000-4000-8000-000000000005',
    ielts65: '20000000-0000-4000-8000-000000000006',
    ieltsLegacy: '20000000-0000-4000-8000-000000000007',
    toeic600: '20000000-0000-4000-8000-000000000008',
    toeic750: '20000000-0000-4000-8000-000000000009',
    busPro: '20000000-0000-4000-8000-000000000010',
  },
  teachers: {
    minhAnh: '30000000-0000-4000-8000-000000000001',
    quocBao: '30000000-0000-4000-8000-000000000002',
    thuHa: '30000000-0000-4000-8000-000000000003',
    ducHuy: '30000000-0000-4000-8000-000000000004',
    ngocLan: '30000000-0000-4000-8000-000000000005',
    vanTungInactive: '30000000-0000-4000-8000-000000000006',
  },
  classes: {
    ieltsFndK01: '40000000-0000-4000-8000-000000000001',
    comBegK01: '40000000-0000-4000-8000-000000000002',
    kidStK01: '40000000-0000-4000-8000-000000000003',
    toeic600K01: '40000000-0000-4000-8000-000000000004',
    ielts65K01: '40000000-0000-4000-8000-000000000005',
    toeic750K01: '40000000-0000-4000-8000-000000000006',
    comIntK01: '40000000-0000-4000-8000-000000000007',
    ieltsLegK00: '40000000-0000-4000-8000-000000000008',
    kidMvK00: '40000000-0000-4000-8000-000000000009',
  },
  students: {
    hv001: '50000000-0000-4000-8000-000000000001',
    hv002: '50000000-0000-4000-8000-000000000002',
    hv003: '50000000-0000-4000-8000-000000000003',
    hv004: '50000000-0000-4000-8000-000000000004',
    hv005: '50000000-0000-4000-8000-000000000005',
    hv006: '50000000-0000-4000-8000-000000000006',
    hv007: '50000000-0000-4000-8000-000000000007',
    hv008: '50000000-0000-4000-8000-000000000008',
    hv009: '50000000-0000-4000-8000-000000000009',
    hv010: '50000000-0000-4000-8000-000000000010',
  },
  guardians: {
    g001: '60000000-0000-4000-8000-000000000001',
    g002: '60000000-0000-4000-8000-000000000002',
    g003: '60000000-0000-4000-8000-000000000003',
    g004: '60000000-0000-4000-8000-000000000004',
  },
  enrollments: {
    e001: '70000000-0000-4000-8000-000000000001',
    e002: '70000000-0000-4000-8000-000000000002',
    e003: '70000000-0000-4000-8000-000000000003',
    e004: '70000000-0000-4000-8000-000000000004',
    e005: '70000000-0000-4000-8000-000000000005',
    e006: '70000000-0000-4000-8000-000000000006',
    e007: '70000000-0000-4000-8000-000000000007',
    e008: '70000000-0000-4000-8000-000000000008',
    e009: '70000000-0000-4000-8000-000000000009',
    e010: '70000000-0000-4000-8000-000000000010',
    e011: '70000000-0000-4000-8000-000000000011',
  },
  payments: {
    p001: '80000000-0000-4000-8000-000000000001',
    p002: '80000000-0000-4000-8000-000000000002',
    p003: '80000000-0000-4000-8000-000000000003',
    p004: '80000000-0000-4000-8000-000000000004',
    p005: '80000000-0000-4000-8000-000000000005',
    p006: '80000000-0000-4000-8000-000000000006',
    p007: '80000000-0000-4000-8000-000000000007',
    p008: '80000000-0000-4000-8000-000000000008',
  },
  consults: {
    c001: '90000000-0000-4000-8000-000000000001',
    c002: '90000000-0000-4000-8000-000000000002',
    c003: '90000000-0000-4000-8000-000000000003',
    c004: '90000000-0000-4000-8000-000000000004',
  },
};

/**
 * Tính số phải thu làm tròn đến đồng khớp ràng buộc `enrollments_amount_due_formula` (SRS §2.5.2).
 *
 * @param {number} appliedFee
 * @param {number} discountPercent
 * @returns {number}
 */
export function calculateAmountDue(appliedFee, discountPercent) {
  return Math.round((appliedFee * (100 - discountPercent)) / 100);
}

/** @type {readonly SeedProgram[]} */
export const SEED_PROGRAMS = [
  {
    id: SEED_IDS.programs.comm,
    name: 'Tiếng Anh Giao tiếp',
    description:
      'Phát triển phản xạ nghe nói và giao tiếp tự tin trong học tập, công việc hằng ngày.',
    is_active: true,
  },
  {
    id: SEED_IDS.programs.kids,
    name: 'Tiếng Anh Thiếu nhi',
    description:
      'Chương trình chuẩn Cambridge dành cho học sinh tiểu học, xây nền tảng phát âm và từ vựng.',
    is_active: true,
  },
  {
    id: SEED_IDS.programs.ielts,
    name: 'Luyện thi IELTS',
    description:
      'Lộ trình luyện thi IELTS học thuật theo mục tiêu band điểm 5.0+ đến 6.5+.',
    is_active: true,
  },
  {
    id: SEED_IDS.programs.toeic,
    name: 'Luyện thi TOEIC',
    description:
      'Ôn luyện trọng tâm kỹ năng nghe đọc và giải đề chuẩn cấu trúc TOEIC quốc tế.',
    is_active: true,
  },
  {
    id: SEED_IDS.programs.businessInactive,
    name: 'Tiếng Anh Thương mại (Ngừng tuyển)',
    description:
      'Chương trình tạm ngừng tuyển sinh mới để kiểm chứng lọc view công khai.',
    is_active: false,
  },
];

/** @type {readonly SeedCourse[]} */
export const SEED_COURSES = [
  {
    id: SEED_IDS.courses.comBeg,
    program_id: SEED_IDS.programs.comm,
    code: 'COM-BEG',
    name: 'Tiếng Anh Giao tiếp Cơ bản',
    description:
      'Củng cố phát âm chuẩn IPA và mẫu câu giao tiếp thông dụng cho người mới bắt đầu.',
    level: 'Beginner',
    duration_weeks: 8,
    list_price: 3_800_000,
    is_active: true,
  },
  {
    id: SEED_IDS.courses.comInt,
    program_id: SEED_IDS.programs.comm,
    code: 'COM-INT',
    name: 'Tiếng Anh Giao tiếp Trung cấp',
    description:
      'Thực hành thuyết trình, thảo luận tình huống công sở và mở rộng vốn từ vựng.',
    level: 'Intermediate',
    duration_weeks: 10,
    list_price: 4_500_000,
    is_active: true,
  },
  {
    id: SEED_IDS.courses.kidSt,
    program_id: SEED_IDS.programs.kids,
    code: 'KID-ST',
    name: 'Tiếng Anh Thiếu nhi Starters',
    description:
      'Làm quen tiếng Anh qua trò chơi tương tác, bài hát và kể chuyện cho bé 6–8 tuổi.',
    level: 'Starters',
    duration_weeks: 12,
    list_price: 3_200_000,
    is_active: true,
  },
  {
    id: SEED_IDS.courses.kidMv,
    program_id: SEED_IDS.programs.kids,
    code: 'KID-MV',
    name: 'Tiếng Anh Thiếu nhi Movers',
    description:
      'Phát triển 4 kỹ năng nghe nói đọc viết chuẩn Cambridge Movers cho bé 8–10 tuổi.',
    level: 'Movers',
    duration_weeks: 12,
    list_price: 3_600_000,
    is_active: true,
  },
  {
    id: SEED_IDS.courses.ieltsFnd,
    program_id: SEED_IDS.programs.ielts,
    code: 'IELTS-FND',
    name: 'IELTS Foundation 5.0+',
    description:
      'Xây dựng nền tảng ngữ pháp học thuật, từ vựng theo chủ đề và chiến lược làm bài IELTS.',
    level: 'Foundation',
    duration_weeks: 12,
    list_price: 6_000_000,
    is_active: true,
  },
  {
    id: SEED_IDS.courses.ielts65,
    program_id: SEED_IDS.programs.ielts,
    code: 'IELTS-65',
    name: 'IELTS Intensive 6.5+',
    description:
      'Luyện đề chuyên sâu 4 kỹ năng, chấm chữa Writing/Speaking 1-1 đạt mục tiêu 6.5+.',
    level: 'Upper-Intermediate',
    duration_weeks: 14,
    list_price: 8_500_000,
    is_active: true,
  },
  {
    id: SEED_IDS.courses.ieltsLegacy,
    program_id: SEED_IDS.programs.ielts,
    code: 'IELTS-LEGACY',
    name: 'IELTS Tổng quát (Ngừng mở mới)',
    description:
      'Khóa học cũ đã có học viên đăng ký, chuyển trạng thái ngừng hoạt động theo BR03.',
    level: 'Intermediate',
    duration_weeks: 10,
    list_price: 5_500_000,
    is_active: false,
  },
  {
    id: SEED_IDS.courses.toeic600,
    program_id: SEED_IDS.programs.toeic,
    code: 'TOEIC-600',
    name: 'Luyện thi TOEIC 600+',
    description:
      'Hệ thống hóa ngữ pháp trọng tâm và kỹ thuật nghe đọc đạt chuẩn đầu ra 600+.',
    level: 'Intermediate',
    duration_weeks: 10,
    list_price: 4_200_000,
    is_active: true,
  },
  {
    id: SEED_IDS.courses.toeic750,
    program_id: SEED_IDS.programs.toeic,
    code: 'TOEIC-750',
    name: 'Luyện thi TOEIC 750+',
    description:
      'Tăng tốc giải đề nâng cao Part 5–7 và luyện nghe tốc độ cao cho mục tiêu 750+.',
    level: 'Upper-Intermediate',
    duration_weeks: 12,
    list_price: 5_200_000,
    is_active: true,
  },
  {
    id: SEED_IDS.courses.busPro,
    program_id: SEED_IDS.programs.businessInactive,
    code: 'BUS-PRO',
    name: 'Tiếng Anh Thương mại Chuyên sâu',
    description:
      'Thuộc chương trình đã ngừng hoạt động nhằm kiểm chứng lọc view public_courses.',
    level: 'Upper-Intermediate',
    duration_weeks: 10,
    list_price: 6_500_000,
    is_active: true,
  },
];

/** @type {readonly SeedTeacher[]} */
export const SEED_TEACHERS = [
  {
    id: SEED_IDS.teachers.minhAnh,
    full_name: 'Nguyễn Minh Anh',
    phone: '0901112201',
    email: 'minhanh.gv@globallink.edu.vn',
    expertise: 'IELTS Academic 8.5',
    is_active: true,
  },
  {
    id: SEED_IDS.teachers.quocBao,
    full_name: 'Trần Quốc Bảo',
    phone: '0901112202',
    email: 'quocbao.gv@globallink.edu.vn',
    expertise: 'Giao tiếp & Phát âm',
    is_active: true,
  },
  {
    id: SEED_IDS.teachers.thuHa,
    full_name: 'Lê Thị Thu Hà',
    phone: '0901112203',
    email: 'thuha.gv@globallink.edu.vn',
    expertise: 'Tiếng Anh Thiếu nhi - TESOL',
    is_active: true,
  },
  {
    id: SEED_IDS.teachers.ducHuy,
    full_name: 'Phạm Đức Huy',
    phone: '0901112204',
    email: 'duchuy.gv@globallink.edu.vn',
    expertise: 'Luyện thi TOEIC 4 kỹ năng',
    is_active: true,
  },
  {
    id: SEED_IDS.teachers.ngocLan,
    full_name: 'Võ Ngọc Lan',
    phone: '0901112205',
    email: 'ngoclan.gv@globallink.edu.vn',
    expertise: 'IELTS Writing & Speaking',
    is_active: true,
  },
  {
    id: SEED_IDS.teachers.vanTungInactive,
    full_name: 'Hoàng Văn Tùng',
    phone: '0901112206',
    email: 'vantung.gv@globallink.edu.vn',
    expertise: 'Tiếng Anh Thương mại',
    is_active: false,
  },
];

/** @type {readonly SeedClass[]} */
export const SEED_CLASSES = [
  {
    id: SEED_IDS.classes.ieltsFndK01,
    code: 'IELTS-FND-K01',
    course_id: SEED_IDS.courses.ieltsFnd,
    teacher_id: SEED_IDS.teachers.minhAnh,
    start_date: '2027-01-12',
    max_students: 12,
    schedule_text: 'Thứ 3 - Thứ 5 - Thứ 7 (18:30 - 20:00)',
    status: 'enrolling',
  },
  {
    id: SEED_IDS.classes.comBegK01,
    code: 'COM-BEG-K01',
    course_id: SEED_IDS.courses.comBeg,
    teacher_id: SEED_IDS.teachers.quocBao,
    start_date: '2027-01-15',
    max_students: 10,
    schedule_text: 'Thứ 2 - Thứ 4 - Thứ 6 (18:00 - 19:30)',
    status: 'enrolling',
  },
  {
    id: SEED_IDS.classes.kidStK01,
    code: 'KID-ST-K01',
    course_id: SEED_IDS.courses.kidSt,
    teacher_id: SEED_IDS.teachers.thuHa,
    start_date: '2027-01-18',
    max_students: 8,
    schedule_text: 'Thứ 7 - Chủ nhật (09:00 - 10:30)',
    status: 'enrolling',
  },
  {
    id: SEED_IDS.classes.toeic600K01,
    code: 'TOEIC-600-K01',
    course_id: SEED_IDS.courses.toeic600,
    teacher_id: SEED_IDS.teachers.ducHuy,
    start_date: '2027-01-20',
    max_students: 2,
    schedule_text: 'Thứ 2 - Thứ 4 - Thứ 6 (19:30 - 21:00)',
    status: 'enrolling',
  },
  {
    id: SEED_IDS.classes.ielts65K01,
    code: 'IELTS-65-K01',
    course_id: SEED_IDS.courses.ielts65,
    teacher_id: SEED_IDS.teachers.ngocLan,
    start_date: '2027-02-01',
    max_students: 2,
    schedule_text: 'Thứ 3 - Thứ 5 (19:00 - 21:00)',
    status: 'enrolling',
  },
  {
    id: SEED_IDS.classes.toeic750K01,
    code: 'TOEIC-750-K01',
    course_id: SEED_IDS.courses.toeic750,
    teacher_id: null,
    start_date: '2027-02-15',
    max_students: 15,
    schedule_text: 'Thứ 3 - Thứ 5 - Thứ 7 (19:30 - 21:00)',
    status: 'preparing',
  },
  {
    id: SEED_IDS.classes.comIntK01,
    code: 'COM-INT-K01',
    course_id: SEED_IDS.courses.comInt,
    teacher_id: SEED_IDS.teachers.quocBao,
    start_date: '2026-11-02',
    max_students: 12,
    schedule_text: 'Thứ 2 - Thứ 4 (18:30 - 20:00)',
    status: 'in_progress',
  },
  {
    id: SEED_IDS.classes.ieltsLegK00,
    code: 'IELTS-LEG-K00',
    course_id: SEED_IDS.courses.ieltsLegacy,
    teacher_id: SEED_IDS.teachers.minhAnh,
    start_date: '2026-08-03',
    max_students: 10,
    schedule_text: 'Thứ 3 - Thứ 5 (18:00 - 20:00)',
    status: 'completed',
  },
  {
    id: SEED_IDS.classes.kidMvK00,
    code: 'KID-MV-K00',
    course_id: SEED_IDS.courses.kidMv,
    teacher_id: null,
    start_date: '2027-01-25',
    max_students: 10,
    schedule_text: 'Thứ 7 - Chủ nhật (14:00 - 15:30)',
    status: 'cancelled',
  },
];

/** @type {readonly SeedStudent[]} */
export const SEED_STUDENTS = [
  {
    id: SEED_IDS.students.hv001,
    student_code: 'HV-2026-001',
    full_name: 'Nguyễn Văn An',
    date_of_birth: '2001-05-14',
    phone: '0912345001',
    email: 'an.nguyen01@example.com',
  },
  {
    id: SEED_IDS.students.hv002,
    student_code: 'HV-2026-002',
    full_name: 'Trần Thị Bình',
    date_of_birth: '1999-11-22',
    phone: '0912345002',
    email: 'binh.tran02@example.com',
  },
  {
    id: SEED_IDS.students.hv003,
    student_code: 'HV-2026-003',
    full_name: 'Lê Hoàng Cường',
    date_of_birth: '2003-03-08',
    phone: '0912345003',
    email: 'cuong.le03@example.com',
  },
  {
    id: SEED_IDS.students.hv004,
    student_code: 'HV-2026-004',
    full_name: 'Phạm Minh Dung',
    date_of_birth: '1998-09-30',
    phone: '0912345004',
    email: 'dung.pham04@example.com',
  },
  {
    id: SEED_IDS.students.hv005,
    student_code: 'HV-2026-005',
    full_name: 'Võ Gia Em',
    date_of_birth: '2015-06-18',
    phone: '0912345005',
    email: null,
  },
  {
    id: SEED_IDS.students.hv006,
    student_code: 'HV-2026-006',
    full_name: 'Đặng Ngọc Hân',
    date_of_birth: '2014-08-25',
    phone: '0912345006',
    email: null,
  },
  {
    id: SEED_IDS.students.hv007,
    student_code: 'HV-2026-007',
    full_name: 'Bùi Quốc Khánh',
    date_of_birth: '2016-02-11',
    phone: '0912345007',
    email: null,
  },
  {
    id: SEED_IDS.students.hv008,
    student_code: 'HV-2026-008',
    full_name: 'Ngô Thanh Lâm',
    date_of_birth: '2002-12-03',
    phone: '0912345008',
    email: 'lam.ngo08@example.com',
  },
  {
    id: SEED_IDS.students.hv009,
    student_code: 'HV-2026-009',
    full_name: 'Đỗ Hải My',
    date_of_birth: '2000-07-19',
    phone: '0912345009',
    email: 'my.do09@example.com',
  },
  {
    id: SEED_IDS.students.hv010,
    student_code: 'HV-2026-010',
    full_name: 'Hồ Thị Phương',
    date_of_birth: '2004-04-28',
    phone: '0912345010',
    email: 'phuong.ho10@example.com',
  },
];

/** @type {readonly SeedGuardian[]} */
export const SEED_GUARDIANS = [
  {
    id: SEED_IDS.guardians.g001,
    student_id: SEED_IDS.students.hv005,
    full_name: 'Nguyễn Thị Mai',
    relationship: 'Mẹ',
    phone: '0988111001',
    email: 'mai.phuhuynh@example.com',
    is_active: true,
  },
  {
    id: SEED_IDS.guardians.g002,
    student_id: SEED_IDS.students.hv005,
    full_name: 'Võ Văn Hùng',
    relationship: 'Cha',
    phone: '0988111002',
    email: 'hung.phuhuynh@example.com',
    is_active: true,
  },
  {
    id: SEED_IDS.guardians.g003,
    student_id: SEED_IDS.students.hv006,
    full_name: 'Đặng Thị Hương',
    relationship: 'Mẹ',
    phone: '0988111003',
    email: 'huong.phuhuynh@example.com',
    is_active: true,
  },
  {
    id: SEED_IDS.guardians.g004,
    student_id: SEED_IDS.students.hv006,
    full_name: 'Đặng Văn Long',
    relationship: 'Bác',
    phone: '0988111004',
    email: null,
    is_active: false,
  },
];

/** @type {readonly SeedEnrollment[]} */
export const SEED_ENROLLMENTS = [
  {
    id: SEED_IDS.enrollments.e001,
    student_id: SEED_IDS.students.hv001,
    class_id: SEED_IDS.classes.ieltsFndK01,
    applied_fee: 6_000_000,
    discount_percent: 10,
    amount_due: calculateAmountDue(6_000_000, 10),
    created_at: '2026-12-10T09:00:00.000Z',
  },
  {
    id: SEED_IDS.enrollments.e002,
    student_id: SEED_IDS.students.hv002,
    class_id: SEED_IDS.classes.ieltsFndK01,
    applied_fee: 6_000_000,
    discount_percent: 0,
    amount_due: calculateAmountDue(6_000_000, 0),
    created_at: '2026-12-10T10:30:00.000Z',
  },
  {
    id: SEED_IDS.enrollments.e003,
    student_id: SEED_IDS.students.hv003,
    class_id: SEED_IDS.classes.comBegK01,
    applied_fee: 3_800_000,
    discount_percent: 0,
    amount_due: calculateAmountDue(3_800_000, 0),
    created_at: '2026-12-11T08:45:00.000Z',
  },
  {
    id: SEED_IDS.enrollments.e004,
    student_id: SEED_IDS.students.hv004,
    class_id: SEED_IDS.classes.comBegK01,
    applied_fee: 3_800_000,
    discount_percent: 15,
    amount_due: calculateAmountDue(3_800_000, 15),
    created_at: '2026-12-11T14:15:00.000Z',
  },
  {
    id: SEED_IDS.enrollments.e005,
    student_id: SEED_IDS.students.hv005,
    class_id: SEED_IDS.classes.kidStK01,
    applied_fee: 3_200_000,
    discount_percent: 5,
    amount_due: calculateAmountDue(3_200_000, 5),
    created_at: '2026-12-12T09:20:00.000Z',
  },
  {
    id: SEED_IDS.enrollments.e006,
    student_id: SEED_IDS.students.hv006,
    class_id: SEED_IDS.classes.kidStK01,
    applied_fee: 3_200_000,
    discount_percent: 0,
    amount_due: calculateAmountDue(3_200_000, 0),
    created_at: '2026-12-12T15:00:00.000Z',
  },
  {
    id: SEED_IDS.enrollments.e007,
    student_id: SEED_IDS.students.hv004,
    class_id: SEED_IDS.classes.toeic600K01,
    applied_fee: 4_200_000,
    discount_percent: 0,
    amount_due: calculateAmountDue(4_200_000, 0),
    created_at: '2026-12-13T10:00:00.000Z',
  },
  {
    id: SEED_IDS.enrollments.e008,
    student_id: SEED_IDS.students.hv008,
    class_id: SEED_IDS.classes.toeic600K01,
    applied_fee: 4_200_000,
    discount_percent: 10,
    amount_due: calculateAmountDue(4_200_000, 10),
    created_at: '2026-12-13T16:10:00.000Z',
  },
  {
    id: SEED_IDS.enrollments.e009,
    student_id: SEED_IDS.students.hv009,
    class_id: SEED_IDS.classes.ielts65K01,
    applied_fee: 8_500_000,
    discount_percent: 20,
    amount_due: calculateAmountDue(8_500_000, 20),
    created_at: '2026-12-14T11:00:00.000Z',
  },
  {
    id: SEED_IDS.enrollments.e010,
    student_id: SEED_IDS.students.hv008,
    class_id: SEED_IDS.classes.comIntK01,
    applied_fee: 4_500_000,
    discount_percent: 0,
    amount_due: calculateAmountDue(4_500_000, 0),
    created_at: '2026-10-25T09:00:00.000Z',
  },
  {
    id: SEED_IDS.enrollments.e011,
    student_id: SEED_IDS.students.hv009,
    class_id: SEED_IDS.classes.ieltsLegK00,
    applied_fee: 5_500_000,
    discount_percent: 0,
    amount_due: calculateAmountDue(5_500_000, 0),
    created_at: '2026-07-20T09:00:00.000Z',
  },
];

/** @type {readonly SeedPayment[]} */
export const SEED_PAYMENTS = [
  {
    id: SEED_IDS.payments.p001,
    enrollment_id: SEED_IDS.enrollments.e001,
    amount: 2_000_000,
    method: 'bank_transfer',
    paid_at: '2026-12-10T10:00:00.000Z',
    note: 'Đặt cọc học phí đợt 1 lớp IELTS Foundation',
  },
  {
    id: SEED_IDS.payments.p002,
    enrollment_id: SEED_IDS.enrollments.e002,
    amount: 3_000_000,
    method: 'cash',
    paid_at: '2026-12-10T11:00:00.000Z',
    note: 'Thu học phí đợt 1 tại quầy',
  },
  {
    id: SEED_IDS.payments.p003,
    enrollment_id: SEED_IDS.enrollments.e002,
    amount: 3_000_000,
    method: 'bank_transfer',
    paid_at: '2026-12-14T15:30:00.000Z',
    note: 'Thu phần học phí còn lại đợt 2',
  },
  {
    id: SEED_IDS.payments.p004,
    enrollment_id: SEED_IDS.enrollments.e004,
    amount: 1_500_000,
    method: 'cash',
    paid_at: '2026-12-11T15:00:00.000Z',
    note: 'Thu trước một phần lớp Giao tiếp Cơ bản',
  },
  {
    id: SEED_IDS.payments.p005,
    enrollment_id: SEED_IDS.enrollments.e005,
    amount: 1_040_000,
    method: 'bank_transfer',
    paid_at: '2026-12-12T10:00:00.000Z',
    note: 'Phụ huynh chuyển khoản đợt 1 lớp Starters',
  },
  {
    id: SEED_IDS.payments.p006,
    enrollment_id: SEED_IDS.enrollments.e006,
    amount: 3_200_000,
    method: 'cash',
    paid_at: '2026-12-12T15:30:00.000Z',
    note: 'Hoàn tất học phí lớp Starters',
  },
  {
    id: SEED_IDS.payments.p007,
    enrollment_id: SEED_IDS.enrollments.e010,
    amount: 4_500_000,
    method: 'bank_transfer',
    paid_at: '2026-10-26T09:30:00.000Z',
    note: 'Hoàn tất học phí lớp Giao tiếp Trung cấp',
  },
  {
    id: SEED_IDS.payments.p008,
    enrollment_id: SEED_IDS.enrollments.e011,
    amount: 5_500_000,
    method: 'bank_transfer',
    paid_at: '2026-07-21T14:00:00.000Z',
    note: 'Hoàn tất học phí khóa IELTS Tổng quát',
  },
];

/** @type {readonly SeedConsultRequest[]} */
export const SEED_CONSULT_REQUESTS = [
  {
    id: SEED_IDS.consults.c001,
    full_name: 'Trần Minh Khôi',
    contact: '0938123456',
    content:
      'Mình muốn hỏi lịch khai giảng và học phí lớp IELTS Foundation buổi tối.',
    consent: true,
    status: 'new',
    staff_note: null,
    handled_at: null,
  },
  {
    id: SEED_IDS.consults.c002,
    full_name: 'Nguyễn Thu Thảo',
    contact: 'thuthao.parent@example.com',
    content:
      'Bé nhà mình 7 tuổi chưa học tiếng Anh bao giờ, nhờ trung tâm tư vấn lớp Starters cuối tuần.',
    consent: true,
    status: 'processing',
    staff_note:
      'Đã gọi trao đổi sơ bộ với phụ huynh, hẹn 17h chiều mai đến làm bài xếp lớp.',
    handled_at: '2026-12-16T09:30:00.000Z',
  },
  {
    id: SEED_IDS.consults.c003,
    full_name: 'Phạm Tuấn Anh',
    contact: '0977654321',
    content:
      'Cần tư vấn khóa TOEIC 600+ để kịp nộp chứng chỉ tốt nghiệp đại học.',
    consent: true,
    status: 'done',
    staff_note:
      'Đã gửi lộ trình 10 tuần lớp TOEIC-600-K01 và học phí qua Zalo.',
    handled_at: '2026-12-15T14:20:00.000Z',
  },
  {
    id: SEED_IDS.consults.c004,
    full_name: 'Lê Ngọc Diệp',
    contact: 'diep.le@example.com',
    content:
      'Hỏi thông tin lớp Tiếng Anh Thương mại chuyên sâu cho nhân sự doanh nghiệp.',
    consent: true,
    status: 'closed',
    staff_note:
      'Đã thông báo chương trình thương mại đang tạm ngừng tuyển, khách chọn lưu thông tin khi mở lại.',
    handled_at: '2026-12-14T16:45:00.000Z',
  },
];

/**
 * Kiểm tra toàn vẹn toàn bộ bộ dữ liệu mẫu so với các quy tắc nghiệp vụ (GL-61, GL-63).
 * Ném Error nếu có bất kỳ vi phạm nào.
 */
export function validateSeedDataset() {
  const accountRoles = new Set(SEED_ACCOUNTS.map((a) => a.role));
  if (
    SEED_ACCOUNTS.length !== 4 ||
    !accountRoles.has('admin') ||
    !accountRoles.has('academic') ||
    !accountRoles.has('advisor') ||
    !accountRoles.has('cashier')
  ) {
    throw new Error('SEED_ACCOUNTS phải gồm đủ 4 vai trò admin, academic, advisor, cashier.');
  }

  const allIds = [
    ...SEED_PROGRAMS.map((x) => x.id),
    ...SEED_COURSES.map((x) => x.id),
    ...SEED_TEACHERS.map((x) => x.id),
    ...SEED_CLASSES.map((x) => x.id),
    ...SEED_STUDENTS.map((x) => x.id),
    ...SEED_GUARDIANS.map((x) => x.id),
    ...SEED_ENROLLMENTS.map((x) => x.id),
    ...SEED_PAYMENTS.map((x) => x.id),
    ...SEED_CONSULT_REQUESTS.map((x) => x.id),
  ];
  if (new Set(allIds).size !== allIds.length) {
    throw new Error('Phát hiện UUID bị trùng trong dữ liệu mẫu.');
  }

  const programMap = new Map(SEED_PROGRAMS.map((p) => [p.id, p]));
  const courseMap = new Map(SEED_COURSES.map((c) => [c.id, c]));
  const teacherMap = new Map(SEED_TEACHERS.map((t) => [t.id, t]));
  const classMap = new Map(SEED_CLASSES.map((c) => [c.id, c]));
  const studentMap = new Map(SEED_STUDENTS.map((s) => [s.id, s]));
  const enrollmentMap = new Map(SEED_ENROLLMENTS.map((e) => [e.id, e]));

  if (new Set(SEED_COURSES.map((c) => c.code)).size !== SEED_COURSES.length) {
    throw new Error('Mã khóa học (courses.code) bị trùng.');
  }
  if (new Set(SEED_CLASSES.map((c) => c.code)).size !== SEED_CLASSES.length) {
    throw new Error('Mã lớp học (classes.code) bị trùng.');
  }
  if (new Set(SEED_STUDENTS.map((s) => s.student_code)).size !== SEED_STUDENTS.length) {
    throw new Error('Mã học viên (students.student_code) bị trùng.');
  }

  for (const course of SEED_COURSES) {
    if (!programMap.has(course.program_id)) {
      throw new Error(`Khóa học ${course.code} tham chiếu program_id không tồn tại.`);
    }
    if (course.duration_weeks <= 0 || course.list_price < 0) {
      throw new Error(`Khóa học ${course.code} vi phạm duration_weeks/list_price.`);
    }
  }

  for (const cls of SEED_CLASSES) {
    if (!courseMap.has(cls.course_id)) {
      throw new Error(`Lớp ${cls.code} tham chiếu course_id không tồn tại.`);
    }
    if (cls.teacher_id !== null && !teacherMap.has(cls.teacher_id)) {
      throw new Error(`Lớp ${cls.code} tham chiếu teacher_id không tồn tại.`);
    }
    if (
      ['enrolling', 'in_progress', 'completed'].includes(cls.status) &&
      cls.teacher_id === null
    ) {
      throw new Error(`Lớp ${cls.code} ở trạng thái ${cls.status} nhưng thiếu teacher_id (BR04).`);
    }
    if (cls.max_students <= 0) {
      throw new Error(`Lớp ${cls.code} có max_students <= 0.`);
    }
  }

  const classEnrollCounts = new Map();
  const studentClassPairs = new Set();

  for (const enrollment of SEED_ENROLLMENTS) {
    const student = studentMap.get(enrollment.student_id);
    const cls = classMap.get(enrollment.class_id);
    if (!student || !cls) {
      throw new Error(`Đăng ký ${enrollment.id} tham chiếu student/class không tồn tại.`);
    }
    if (cls.status === 'preparing' || cls.status === 'cancelled') {
      throw new Error(
        `Đăng ký ${enrollment.id} gắn vào lớp ${cls.code} ở trạng thái ${cls.status} (BR05).`
      );
    }

    const pairKey = `${enrollment.student_id}:${enrollment.class_id}`;
    if (studentClassPairs.has(pairKey)) {
      throw new Error(`Đăng ký trùng học viên/lớp: ${pairKey} (BR07).`);
    }
    studentClassPairs.add(pairKey);

    classEnrollCounts.set(
      enrollment.class_id,
      (classEnrollCounts.get(enrollment.class_id) ?? 0) + 1
    );

    if (enrollment.discount_percent < 0 || enrollment.discount_percent > 50) {
      throw new Error(`Đăng ký ${enrollment.id} có mức giảm ngoài 0..50 (BR10).`);
    }

    const expectedDue = calculateAmountDue(
      enrollment.applied_fee,
      enrollment.discount_percent
    );
    if (enrollment.amount_due !== expectedDue) {
      throw new Error(
        `Đăng ký ${enrollment.id} sai amount_due: ${enrollment.amount_due} != ${expectedDue}.`
      );
    }

    const enrollYear = Number(enrollment.created_at.slice(0, 4));
    const birthYear = Number(student.date_of_birth.slice(0, 4));
    if (enrollYear - birthYear < 18) {
      const hasActiveGuardian = SEED_GUARDIANS.some(
        (g) => g.student_id === student.id && g.is_active
      );
      if (!hasActiveGuardian) {
        throw new Error(
          `Học viên dưới 18 tuổi ${student.student_code} đã đăng ký nhưng thiếu người giám hộ active (BR08).`
        );
      }
    }
  }

  for (const [classId, count] of classEnrollCounts.entries()) {
    const cls = classMap.get(classId);
    if (cls && count > cls.max_students) {
      throw new Error(`Lớp ${cls.code} vượt sĩ số tối đa (${count}/${cls.max_students}) (BR06).`);
    }
  }

  for (const guardian of SEED_GUARDIANS) {
    if (!studentMap.has(guardian.student_id)) {
      throw new Error(`Người giám hộ ${guardian.id} tham chiếu student_id không tồn tại.`);
    }
  }

  const paidByEnrollment = new Map();
  for (const payment of SEED_PAYMENTS) {
    const enrollment = enrollmentMap.get(payment.enrollment_id);
    if (!enrollment) {
      throw new Error(`Phiếu thu ${payment.id} tham chiếu enrollment_id không tồn tại.`);
    }
    if (payment.amount <= 0) {
      throw new Error(`Phiếu thu ${payment.id} có số tiền <= 0 (BR11).`);
    }
    paidByEnrollment.set(
      payment.enrollment_id,
      (paidByEnrollment.get(payment.enrollment_id) ?? 0) + payment.amount
    );
  }

  for (const [enrollmentId, totalPaid] of paidByEnrollment.entries()) {
    const enrollment = enrollmentMap.get(enrollmentId);
    if (enrollment && totalPaid > enrollment.amount_due) {
      throw new Error(
        `Tổng thu của đăng ký ${enrollmentId} (${totalPaid}) vượt số phải thu (${enrollment.amount_due}) (BR11).`
      );
    }
  }

  for (const consult of SEED_CONSULT_REQUESTS) {
    if (consult.consent !== true) {
      throw new Error(`Yêu cầu tư vấn ${consult.id} thiếu consent = true (BR18).`);
    }
  }
}
