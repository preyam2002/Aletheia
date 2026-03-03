import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { OracleResolution } from '@/lib/models/OracleResolution';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    await connectToDatabase();
    const { address } = await params;

    const resolutions = await OracleResolution.find({ oracleAddress: address })
      .sort({ createdAt: -1 })
      .limit(50);

    return NextResponse.json(resolutions);
  } catch (error) {
    console.error('Error fetching pending resolutions:', error);
    return NextResponse.json({ error: 'Failed to fetch resolutions' }, { status: 500 });
  }
}
