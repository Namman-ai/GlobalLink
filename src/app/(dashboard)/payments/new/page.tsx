import { NewPaymentFlow } from '@/components/payments/NewPaymentFlow';
import { isValidUuid } from '@/lib/api/validators';

interface NewPaymentPageProps {
  searchParams: Promise<{
    student_id?: string | string[];
    enrollment_id?: string | string[];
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

export default async function NewPaymentPage({
  searchParams,
}: NewPaymentPageProps) {
  const params = await searchParams;
  const initialStudentId = getValidUuidParam(params.student_id);
  const initialEnrollmentId = getValidUuidParam(params.enrollment_id);

  return (
    <NewPaymentFlow
      initialStudentId={initialStudentId}
      initialEnrollmentId={initialEnrollmentId}
    />
  );
}
