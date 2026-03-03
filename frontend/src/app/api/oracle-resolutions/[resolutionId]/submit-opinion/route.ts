import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { OracleResolution } from '@/lib/models/OracleResolution';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ resolutionId: string }> }
) {
  try {
    await connectToDatabase();
    const { resolutionId } = await params;
    const body = await request.json();

    const resolution = await OracleResolution.findOne({ resolutionId });
    if (!resolution) {
      return NextResponse.json({ error: 'Resolution not found' }, { status: 404 });
    }

    resolution.opinions = resolution.opinions || [];
    resolution.opinions.push({
      oracleId: body.oracleAddress,
      oracleAddress: body.oracleAddress,
      oracleName: body.oracleName || '',
      vote: body.outcome,
      confidence: body.confidence || 50,
      reasoning: body.reasoning || '',
      submittedAt: new Date(),
      responseTime: 0,
    });

    await resolution.save();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error submitting opinion:', error);
    return NextResponse.json({ error: 'Failed to submit opinion' }, { status: 500 });
  }
}
