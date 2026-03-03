import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Resolution } from '@/lib/models/Resolution';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();

    const resolution = new Resolution({
      marketId: body.marketId,
      outcome: body.outcome,
      resolver: body.resolver,
      txDigest: body.txDigest,
      resolvedAt: Date.now(),
    });

    await resolution.save();

    return NextResponse.json({ success: true, resolution }, { status: 201 });
  } catch (error) {
    console.error('Error voting:', error);
    return NextResponse.json({ error: 'Failed to vote' }, { status: 500 });
  }
}
