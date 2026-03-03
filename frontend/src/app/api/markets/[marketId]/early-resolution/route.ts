import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';
import { EarlyResolution } from '@/lib/models/EarlyResolution';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ marketId: string }> }
) {
  try {
    await connectToDatabase();
    const { marketId } = await params;

    const requests = await EarlyResolution.find({ marketId }).sort({ createdAt: -1 });
    return NextResponse.json({ requests });
  } catch (error) {
    console.error('Error fetching early resolution requests:', error);
    return NextResponse.json({ error: 'Failed to fetch early resolution requests' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ marketId: string }> }
) {
  try {
    await connectToDatabase();
    const { marketId } = await params;
    const body = await request.json();

    const market = await Market.findOne({ marketId });

    if (!market) {
      return NextResponse.json({ error: 'Market not found' }, { status: 404 });
    }

    if (market.isResolved) {
      return NextResponse.json({ error: 'Market already resolved' }, { status: 400 });
    }

    const existingRequest = await EarlyResolution.findOne({
      marketId,
      status: { $in: ['pending', 'voting'] },
    });

    if (existingRequest) {
      return NextResponse.json({ error: 'Early resolution already requested' }, { status: 400 });
    }

    const votingDeadline = new Date();
    votingDeadline.setHours(votingDeadline.getHours() + 24);

    const earlyResolution = new EarlyResolution({
      marketId,
      requester: body.requester,
      sealBlobId: body.sealBlobId,
      depositTxDigest: body.depositTxDigest,
      depositAmount: 1000000000,
      status: 'voting',
      votingDeadline,
      requiredVotes: 3,
      requiredConsensus: 66,
      approveVotes: 0,
      rejectVotes: 0,
      abstainVotes: 0,
    });

    await earlyResolution.save();

    return NextResponse.json({
      success: true,
      earlyResolution: {
        id: earlyResolution._id,
        marketId: earlyResolution.marketId,
        status: earlyResolution.status,
        createdAt: earlyResolution.createdAt,
      },
    }, { status: 201 });
  } catch (error) {
    console.error('Error creating early resolution request:', error);
    return NextResponse.json({ error: 'Failed to create early resolution request' }, { status: 500 });
  }
}
