import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { EarlyResolutionVote } from '@/lib/models/EarlyResolutionVote';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    const { id } = await params;

    const votes = await EarlyResolutionVote.find({ earlyResolutionId: id });
    return NextResponse.json(votes);
  } catch (error) {
    console.error('Error fetching votes:', error);
    return NextResponse.json({ error: 'Failed to fetch votes' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectToDatabase();
    const { id } = await params;
    const body = await request.json();

    const vote = new EarlyResolutionVote({
      earlyResolutionId: id,
      voter: body.voter,
      vote: body.vote,
      reasoning: body.reasoning,
      votedAt: new Date(),
    });

    await vote.save();

    return NextResponse.json(vote, { status: 201 });
  } catch (error) {
    console.error('Error creating vote:', error);
    return NextResponse.json({ error: 'Failed to create vote' }, { status: 500 });
  }
}
