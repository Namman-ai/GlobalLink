import type { SupabaseClient } from '@supabase/supabase-js';

export interface CreateEnrollmentInput {
  studentId: string;
  classId: string;
  discountPercent: number;
}

export class EnrollmentRpcError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'EnrollmentRpcError';
    this.code = code;
  }
}

/**
 * Creates an enrollment through the database RPC.
 * The database is the final authority for role, class capacity, duplicate,
 * guardian, fee and concurrency checks.
 */
export async function createEnrollment(
  supabase: SupabaseClient,
  input: CreateEnrollmentInput
): Promise<string> {
  const { data, error } = await supabase.rpc('create_enrollment', {
    p_student_id: input.studentId,
    p_class_id: input.classId,
    p_discount_percent: input.discountPercent,
  });

  if (error) {
    throw new EnrollmentRpcError(error.message, error.code);
  }

  if (typeof data !== 'string' || data.length === 0) {
    throw new EnrollmentRpcError('RPC did not return an enrollment id.', 'INVALID_RPC_RESULT');
  }

  return data;
}
