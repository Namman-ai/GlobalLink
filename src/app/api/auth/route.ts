import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    endpoint: 'auth',
    message: 'Auth API endpoint placeholder',
  });
}

export async function POST() {
  return NextResponse.json(
    {
      endpoint: 'auth',
      message: 'Auth POST handler placeholder',
    },
    { status: 501 }
  );
}
