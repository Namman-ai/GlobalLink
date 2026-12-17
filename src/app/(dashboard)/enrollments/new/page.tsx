import Link from 'next/link';
import { EnrollmentForm, type EnrollmentClassOption, type EnrollmentStudentOption } from './enrollment-form';
import { createClient } from '@/lib/supabase/server';

export const instant = false;

interface StudentRow {
  id: string;
  student_code: string;
  full_name: string;
  date_of_birth: string;
}

interface ClassRow {
  id: string;
  code: string;
  start_date: string;
  max_students: number;
  schedule_text: string | null;
  course: { name: string; list_price: number } | { name: string; list_price: number }[] | null;
  enrollments: { count: number }[] | null;
}

export default async function NewEnrollmentPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Vui lòng đăng nhập để đăng ký lớp.</p>;
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile || profile.role !== 'advisor' || profile.is_active !== true) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">Chỉ nhân viên Tư vấn đang hoạt động mới được đăng ký lớp.</p>;
  }

  const [studentsResult, classesResult] = await Promise.all([
    supabase
      .from('students')
      .select('id, student_code, full_name, date_of_birth')
      .order('full_name')
      .limit(500),
    supabase
      .from('classes')
      .select('id, code, start_date, max_students, schedule_text, course:courses(name, list_price), enrollments(count)')
      .eq('status', 'enrolling')
      .order('start_date')
      .limit(200),
  ]);

  if (studentsResult.error || classesResult.error) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">Không thể tải dữ liệu học viên hoặc lớp tuyển sinh. Vui lòng thử lại.</p>;
  }

  const students = (studentsResult.data ?? []) as StudentRow[];
  const classRows = (classesResult.data ?? []) as unknown as ClassRow[];

  const studentOptions: EnrollmentStudentOption[] = students.map((student) => ({
    id: student.id,
    studentCode: student.student_code,
    fullName: student.full_name,
    dateOfBirth: student.date_of_birth,
  }));

  const classOptions: EnrollmentClassOption[] = classRows.map((row) => {
    const course = Array.isArray(row.course) ? row.course[0] : row.course;
    const enrolledCount = row.enrollments?.[0]?.count ?? 0;
    return {
      id: row.id,
      code: row.code,
      courseName: course?.name ?? 'Khóa học không xác định',
      startDate: row.start_date,
      scheduleText: row.schedule_text,
      maxStudents: row.max_students,
      enrolledCount,
      remainingSeats: Math.max(row.max_students - enrolledCount, 0),
      listPrice: course?.list_price ?? 0,
    };
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Đăng ký lớp học (GL-39)</h2>
          <p className="mt-1 text-sm text-slate-600">Chọn học viên, chọn lớp đang tuyển sinh và nhập mức giảm từ 0 đến 50%.</p>
        </div>
        <Link
          href="/enrollments"
          className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Danh sách đăng ký
        </Link>
      </div>

      {students.length === 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Chưa có hồ sơ học viên. Cần tạo hồ sơ học viên trước khi đăng ký lớp.</p>
      )}
      {classOptions.length === 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Hiện không có lớp ở trạng thái đang tuyển sinh.</p>
      )}

      <EnrollmentForm students={studentOptions} classes={classOptions} />
    </div>
  );
}
