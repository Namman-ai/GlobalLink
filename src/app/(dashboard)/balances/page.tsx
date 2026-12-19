import { BalancesWorkspace } from '@/components/balances/BalancesWorkspace';
import { isValidUuid } from '@/lib/api/validators';
import {
  parseBalanceStatusFilter,
  parseBalanceViewMode,
} from '@/services/balances.service';

interface BalancesPageProps {
  searchParams: Promise<{
    student_id?: string | string[];
    enrollment_id?: string | string[];
    id?: string | string[];
    class_id?: string | string[];
    status?: string | string[];
    view?: string | string[];
  }>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function getValidUuidParam(
  value: string | string[] | undefined
): string | undefined {
  const raw = firstParam(value);
  if (!raw || !isValidUuid(raw)) {
    return undefined;
  }
  return raw.trim();
}

export default async function BalancesPage({
  searchParams,
}: BalancesPageProps) {
  const params = await searchParams;
  const initialStudentId = getValidUuidParam(params.student_id);
  const initialEnrollmentId =
    getValidUuidParam(params.enrollment_id) ?? getValidUuidParam(params.id);
  const initialClassId = getValidUuidParam(params.class_id);

  const parsedStatus = parseBalanceStatusFilter(firstParam(params.status));
  const initialStatus = parsedStatus ?? 'all';

  const parsedView = parseBalanceViewMode(firstParam(params.view));
  const initialView = parsedView ?? 'students';

  return (
    <BalancesWorkspace
      initialStudentId={initialStudentId}
      initialEnrollmentId={initialEnrollmentId}
      initialClassId={initialClassId}
      initialStatus={initialStatus}
      initialView={initialView}
    />
  );
}
