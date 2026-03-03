import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Follow } from '@/lib/models/Follow';
import { User } from '@/lib/models/User';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    await connectToDatabase();
    const { address } = await params;
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '50');

    const follows = await Follow.find({ follower: address })
      .limit(limit)
      .lean();

    const followingAddresses = follows.map(f => f.following);
    const users = await User.find({ address: { $in: followingAddresses } });

    return NextResponse.json(users);
  } catch (error) {
    console.error('Error fetching following:', error);
    return NextResponse.json({ error: 'Failed to fetch following' }, { status: 500 });
  }
}
