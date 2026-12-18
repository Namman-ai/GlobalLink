import { NewEnrollmentFlow } from '@/components/enrollments/NewEnrollmentFlow';
import { isValidUuid } from '@/lib/api/validators';

interface NewEnrollmentPageProps {
  searchParams: Promise<{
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

export default async function NewEnrollmentPage({
  searchParams,
}: NewEnrollmentPageProps) {
  const params = await searchParams;
  const initialStudentId = getValidUuidParam(params.student_id);
  const initialClassId = getValidUuidParam(params.class_id);

  return (
    <NewEnrollmentFlow
      initialStudentId={initialStudentId}
      initialClassId={initialClassId}
    />
  );
}
