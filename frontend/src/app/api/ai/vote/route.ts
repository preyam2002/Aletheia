import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { MarketSuggestion } from '@/lib/models/MarketSuggestion';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();

    const { suggestionId, vote } = body;

    const suggestion = await MarketSuggestion.findOne({ _id: suggestionId });
    if (!suggestion) {
      return NextResponse.json({ error: 'Suggestion not found' }, { status: 404 });
    }

    if (vote === 'up') {
      suggestion.votes = {
        upvotes: (suggestion.votes?.upvotes || 0) + 1,
        downvotes: suggestion.votes?.downvotes || 0,
      };
    } else {
      suggestion.votes = {
        upvotes: suggestion.votes?.upvotes || 0,
        downvotes: (suggestion.votes?.downvotes || 0) + 1,
      };
    }

    await suggestion.save();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error voting:', error);
    return NextResponse.json({ error: 'Failed to vote' }, { status: 500 });
  }
}
