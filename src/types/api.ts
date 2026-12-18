export type ErrorCode =
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'INVALID_DISCOUNT'
  | 'GUARDIAN_REQUIRED'
  | 'LAST_GUARDIAN_REQUIRED'
  | 'CLASS_NOT_ENROLLING'
  | 'DUPLICATE_ENROLLMENT'
  | 'CLASS_FULL'
  | 'INVALID_AMOUNT'
  | 'AMOUNT_EXCEEDS_BALANCE'
  | 'TEACHER_REQUIRED'
  | 'INVALID_STATUS_TRANSITION'
  | 'CLASS_HAS_ENROLLMENTS'
  | 'MAX_STUDENTS_BELOW_ENROLLED'
  | 'RATE_LIMITED'
  | 'CONFLICT'
  | 'INTERNAL_ERROR'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'NOT_IMPLEMENTED';

export interface ApiErrorPayload {
  code: ErrorCode;
  message: string;
  field?: string;
}

export interface ApiErrorResponse {
  error: ApiErrorPayload;
}

export interface ApiSuccessResponse<T> {
  data: T;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}
