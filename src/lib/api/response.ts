import { NextResponse } from 'next/server';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  ErrorCode,
} from '@/types/api';

export function apiSuccess<T>(data: T, status = 200) {
  return NextResponse.json<ApiSuccessResponse<T>>({ data }, { status });
}

export function apiError(
  code: ErrorCode,
  message: string,
  status: number,
  field?: string
) {
  const payload: ApiErrorResponse = {
    error: field ? { code, message, field } : { code, message },
  };
  return NextResponse.json<ApiErrorResponse>(payload, { status });
}

export function apiNotImplemented(endpoint: string) {
  return apiError(
    'NOT_IMPLEMENTED',
    `API ${endpoint} đang ở chế độ khung mẫu, chưa cài đặt nghiệp vụ.`,
    501
  );
}
