import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';
import Trade from '@/lib/models/Trade';
import ProbabilitySnapshot from '@/lib/models/ProbabilitySnapshot';
import { EarlyResolution } from '@/lib/models/EarlyResolution';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ marketId: string }> }
) {
  try {
    await connectToDatabase();
    const { marketId } = await params;
    const { searchParams } = new URL(request.url);
    const path = request.nextUrl.pathname;

    if (path.includes('/trades')) {
      const trades = await Trade.find({ marketId }).sort({ timestamp: 1 });
      return NextResponse.json(trades);
    }

    if (path.includes('/probability')) {
      if (path.includes('/probability/current')) {
        const latest = await ProbabilitySnapshot.findOne({ marketId })
          .select('timestamp probabilityYes qYes qNo outcomeProbabilities outcomeCount outcomeShares')
          .sort({ timestamp: -1 });

        if (!latest) {
          return NextResponse.json({ error: 'No probability data found' }, { status: 404 });
        }

        if (latest.outcomeProbabilities && latest.outcomeProbabilities.length > 0) {
          return NextResponse.json({
            outcomeProbabilities: latest.outcomeProbabilities,
            outcomeCount: latest.outcomeCount,
            timestamp: latest.timestamp,
            outcomeShares: latest.outcomeShares,
          });
        }

        return NextResponse.json({
          probabilityYes: latest.probabilityYes || 5000,
          probabilityNo: 10000 - (latest.probabilityYes || 5000),
          timestamp: latest.timestamp,
          qYes: latest.qYes,
          qNo: latest.qNo,
        });
      }

      const limit = parseInt(searchParams.get('limit') || '100');
      const snapshots = await ProbabilitySnapshot.find({ marketId })
        .select('timestamp probabilityYes qYes qNo outcomeProbabilities outcomeCount')
        .sort({ timestamp: 1 })
        .limit(limit);
      return NextResponse.json(snapshots);
    }

    if (path.includes('/early-resolution')) {
      const requests = await EarlyResolution.find({ marketId }).sort({ createdAt: -1 });
      return NextResponse.json({ requests });
    }

    const market = await Market.findOne({ marketId });
    if (!market) {
      return NextResponse.json({ error: 'Market not found' }, { status: 404 });
    }
    return NextResponse.json(market);
  } catch (error) {
    console.error('Error in market route:', error);
    return NextResponse.json({ error: 'Failed to fetch market' }, { status: 500 });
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

    if (request.nextUrl.pathname.includes('/early-resolution')) {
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
    }

    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (error) {
    console.error('Error in market POST:', error);
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}
