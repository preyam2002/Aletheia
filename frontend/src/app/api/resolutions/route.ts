import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Resolution } from '@/lib/models/Resolution';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const marketId = searchParams.get('marketId');

    const query = marketId ? { marketId } : {};
    const resolutions = await Resolution.find(query).sort({ createdAt: -1 });

    return NextResponse.json(resolutions);
  } catch (error) {
    console.error('Error fetching resolutions:', error);
    return NextResponse.json({ error: 'Failed to fetch resolutions' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();

    const resolution = new Resolution(body);
    await resolution.save();

    return NextResponse.json(resolution, { status: 201 });
  } catch (error) {
    console.error('Error creating resolution:', error);
    return NextResponse.json({ error: 'Failed to create resolution' }, { status: 500 });
  }
}
