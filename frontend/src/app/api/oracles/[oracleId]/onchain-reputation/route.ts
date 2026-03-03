import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Oracle } from '@/lib/models/Oracle';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ oracleId: string }> }
) {
  try {
    await connectToDatabase();
    const { oracleId } = await params;
    const { searchParams } = new URL(request.url);
    const registryId = searchParams.get('registryId');

    const oracle = await Oracle.findOne({ oracleAddress: oracleId });
    if (!oracle) {
      return NextResponse.json({ error: 'Oracle not found' }, { status: 404 });
    }

    return NextResponse.json({
      oracleId: oracle.oracleId,
      reputation: oracle.trustScore || 0,
      totalResolutions: oracle.totalResolutions || 0,
      successfulResolutions: oracle.correctResolutions || 0,
    });
  } catch (error) {
    console.error('Error fetching oracle reputation:', error);
    return NextResponse.json({ error: 'Failed to fetch reputation' }, { status: 500 });
  }
}
