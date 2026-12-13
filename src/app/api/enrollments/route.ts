import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    data: [],
    message: 'Enrollments API endpoint placeholder',
  });
}

export async function POST() {
  return NextResponse.json(
    {
      message: 'Enrollments POST handler placeholder',
    },
    { status: 501 }
  );
}
