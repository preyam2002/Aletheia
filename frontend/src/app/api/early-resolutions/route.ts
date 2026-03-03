import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { EarlyResolution } from '@/lib/models/EarlyResolution';
import { EarlyResolutionVote } from '@/lib/models/EarlyResolutionVote';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const marketId = searchParams.get('marketId');
    const status = searchParams.get('status');

    const query: Record<string, unknown> = {};
    if (marketId) query.marketId = marketId;
    if (status) query.status = status;

    const resolutions = await EarlyResolution.find(query).sort({ createdAt: -1 });
    return NextResponse.json(resolutions);
  } catch (error) {
    console.error('Error fetching early resolutions:', error);
    return NextResponse.json({ error: 'Failed to fetch early resolutions' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();

    const earlyResolution = new EarlyResolution(body);
    await earlyResolution.save();

    return NextResponse.json(earlyResolution, { status: 201 });
  } catch (error) {
    console.error('Error creating early resolution:', error);
    return NextResponse.json({ error: 'Failed to create early resolution' }, { status: 500 });
  }
}
