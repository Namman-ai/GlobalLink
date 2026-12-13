import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    data: [],
    message: 'Consultations API endpoint placeholder',
  });
}

export async function POST() {
  return NextResponse.json(
    {
      message: 'Consultations POST handler placeholder',
    },
    { status: 501 }
  );
}
