const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isNonEmptyString(
  value: unknown,
  minLength = 1,
  maxLength = 1000
): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmedLength = value.trim().length;
  return trimmedLength >= minLength && trimmedLength <= maxLength;
}

export interface PaginationParams {
  page: number;
  pageSize: number;
  search: string;
}

export function parsePagination(searchParams: URLSearchParams): PaginationParams {
  const rawPage = Number(searchParams.get('page') ?? '1');
  const rawPageSize = Number(searchParams.get('pageSize') ?? '20');

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1
      ? Math.min(Math.floor(rawPageSize), 100)
      : 20;
  const search = (searchParams.get('search') ?? '').trim();

  return { page, pageSize, search };
}

/**
 * Tính tuổi tròn tại ngày đăng ký theo múi giờ Việt Nam (`Asia/Ho_Chi_Minh`)
 * để kiểm tra BR08 nhất quán giữa API và hàm PostgreSQL `create_enrollment`.
 */
export function calculateAgeInVietnam(
  dateOfBirth: string,
  referenceDate: Date = new Date()
): number {
  const [birthYear, birthMonth, birthDay] = dateOfBirth.split('-').map(Number);
  if (!birthYear || !birthMonth || !birthDay) {
    return NaN;
  }

  const vnDateString = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(referenceDate);

  const [currYear, currMonth, currDay] = vnDateString.split('-').map(Number);

  let age = currYear - birthYear;
  if (currMonth < birthMonth || (currMonth === birthMonth && currDay < birthDay)) {
    age -= 1;
  }
  return age;
}
