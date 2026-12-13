import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    data: [],
    message: 'Courses API endpoint placeholder',
  });
}

export async function POST() {
  return NextResponse.json(
    {
      message: 'Courses POST handler placeholder',
    },
    { status: 501 }
  );
}
