import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    data: [],
    message: 'Payments API endpoint placeholder',
  });
}

export async function POST() {
  return NextResponse.json(
    {
      message: 'Payments POST handler placeholder',
    },
    { status: 501 }
  );
}
