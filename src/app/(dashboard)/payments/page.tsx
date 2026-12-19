import { PaymentsWorkspace } from '@/components/payments/PaymentsWorkspace';
import { isValidUuid } from '@/lib/api/validators';

interface PaymentsPageProps {
  searchParams: Promise<{
    id?: string | string[];
    enrollment_id?: string | string[];
    student_id?: string | string[];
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

export default async function PaymentsPage({
  searchParams,
}: PaymentsPageProps) {
  const params = await searchParams;
  const initialPaymentId = getValidUuidParam(params.id);
  const initialEnrollmentId = getValidUuidParam(params.enrollment_id);
  const initialStudentId = getValidUuidParam(params.student_id);

  return (
    <PaymentsWorkspace
      initialPaymentId={initialPaymentId}
      initialEnrollmentId={initialEnrollmentId}
      initialStudentId={initialStudentId}
    />
  );
}
