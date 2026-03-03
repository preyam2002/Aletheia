import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { OracleResolution } from '@/lib/models/OracleResolution';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ resolutionId: string }> }
) {
  try {
    await connectToDatabase();
    const { resolutionId } = await params;

    const resolution = await OracleResolution.findOne({ resolutionId });
    if (!resolution) {
      return NextResponse.json({ error: 'Resolution not found' }, { status: 404 });
    }

    return NextResponse.json(resolution);
  } catch (error) {
    console.error('Error fetching resolution:', error);
    return NextResponse.json({ error: 'Failed to fetch resolution' }, { status: 500 });
  }
}
