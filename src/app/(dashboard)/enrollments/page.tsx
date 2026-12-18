import { EnrollmentsWorkspace } from '@/components/enrollments/EnrollmentsWorkspace';
import { isValidUuid } from '@/lib/api/validators';

interface EnrollmentsPageProps {
  searchParams: Promise<{
    id?: string | string[];
    student_id?: string | string[];
    class_id?: string | string[];
  }>;
}

function getValidUuidParam(
  value: string | string[] | undefined
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !isValidUuid(raw)) {
    return undefined;
  }
  return raw.trim();
}

export default async function EnrollmentsPage({
  searchParams,
}: EnrollmentsPageProps) {
  const params = await searchParams;
  const initialEnrollmentId = getValidUuidParam(params.id);
  const initialStudentId = getValidUuidParam(params.student_id);
  const initialClassId = getValidUuidParam(params.class_id);

  return (
    <EnrollmentsWorkspace
      initialEnrollmentId={initialEnrollmentId}
      initialStudentId={initialStudentId}
      initialClassId={initialClassId}
    />
  );
}
