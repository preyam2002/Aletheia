import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { MarketSuggestion } from '@/lib/models/MarketSuggestion';
import { generateMarketSuggestions } from '@/lib/services/aiMarketSuggestions';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    
    const count = parseInt(searchParams.get('count') || '5');
    const category = searchParams.get('category');
    const page = parseInt(searchParams.get('page') || '1');

    const query: Record<string, unknown> = {};
    if (category) {
      query.category = category;
    }

    if (process.env.OPENAI_API_KEY) {
      const generated = await generateMarketSuggestions(count, category || undefined);
      for (const suggestion of generated) {
        await MarketSuggestion.updateOne(
          { statement: suggestion.statement },
          {
            $setOnInsert: {
              ...suggestion,
              votes: { upvotes: 0, downvotes: 0 },
            },
          },
          { upsert: true }
        );
      }
    }

    const suggestions = await MarketSuggestion.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * count)
      .limit(count);

    const total = await MarketSuggestion.countDocuments(query);

    return NextResponse.json({
      suggestions,
      totalPages: Math.ceil(total / count),
      currentPage: page,
    });
  } catch (error) {
    console.error('Error fetching AI suggestions:', error);
    return NextResponse.json({ error: 'Failed to fetch suggestions' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();

    const suggestion = new MarketSuggestion({
      ...body,
      votes: { upvotes: 0, downvotes: 0 },
    });
    await suggestion.save();

    return NextResponse.json(suggestion, { status: 201 });
  } catch (error) {
    console.error('Error creating suggestion:', error);
    return NextResponse.json({ error: 'Failed to create suggestion' }, { status: 500 });
  }
}
