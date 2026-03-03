import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Follow } from '@/lib/models/Follow';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const follower = searchParams.get('follower');
    const following = searchParams.get('following');

    if (!follower || !following) {
      return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
    }

    const follow = await Follow.findOne({ follower, following });
    return NextResponse.json({ isFollowing: !!follow });
  } catch (error) {
    console.error('Error checking follow:', error);
    return NextResponse.json({ error: 'Failed to check follow' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();
    const { follower, following } = body;

    const existing = await Follow.findOne({ follower, following });
    if (existing) {
      return NextResponse.json({ success: true, message: 'Already following' });
    }

    const follow = new Follow({ follower, following });
    await follow.save();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error following:', error);
    return NextResponse.json({ error: 'Failed to follow' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const follower = searchParams.get('follower');
    const following = searchParams.get('following');

    if (!follower || !following) {
      return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
    }

    await Follow.deleteOne({ follower, following });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error unfollowing:', error);
    return NextResponse.json({ error: 'Failed to unfollow' }, { status: 500 });
  }
}
