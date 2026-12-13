import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    data: [],
    message: 'Classes API endpoint placeholder',
  });
}

export async function POST() {
  return NextResponse.json(
    {
      message: 'Classes POST handler placeholder',
    },
    { status: 501 }
  );
}
