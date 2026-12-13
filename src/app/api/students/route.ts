import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    data: [],
    message: 'Students API endpoint placeholder',
  });
}

export async function POST() {
  return NextResponse.json(
    {
      message: 'Students POST handler placeholder',
    },
    { status: 501 }
  );
}
