import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/LoginForm';
import {
  INACTIVE_ACCOUNT_MESSAGE,
  resolveSession,
  type SessionResolution,
} from '@/lib/auth/session';
import { resolvePostLoginRedirect } from '@/services/auth.service';

export const instant = false;

interface LoginPageProps {
  searchParams: Promise<{
    next?: string | string[];
    error?: string | string[];
  }>;
}

function getSingleParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    return value[0];
  }
  return undefined;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextParam = getSingleParam(params.next);
  const errorParam = getSingleParam(params.error);

  let initialError: string | null =
    errorParam === 'inactive' ? INACTIVE_ACCOUNT_MESSAGE : null;

  let resolution: SessionResolution | null = null;
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    try {
      resolution = await resolveSession();
    } catch {
      resolution = null;
    }
  }

  if (resolution?.status === 'authenticated') {
    redirect(resolvePostLoginRedirect(resolution.session.role, nextParam));
  }

  if (resolution?.status === 'inactive' && !initialError) {
    initialError = INACTIVE_ACCOUNT_MESSAGE;
  }

  return <LoginForm nextPath={nextParam} initialError={initialError} />;
}
