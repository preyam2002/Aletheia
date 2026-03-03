import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Follow } from '@/lib/models/Follow';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const address = searchParams.get('address');

    if (address) {
      const following = await Follow.find({ follower: address });
      const followers = await Follow.find({ following: address });
      return NextResponse.json({ following, followers });
    }

    const follows = await Follow.find();
    return NextResponse.json(follows);
  } catch (error) {
    console.error('Error fetching follows:', error);
    return NextResponse.json({ error: 'Failed to fetch follows' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();

    const follow = new Follow(body);
    await follow.save();

    return NextResponse.json(follow, { status: 201 });
  } catch (error) {
    console.error('Error creating follow:', error);
    return NextResponse.json({ error: 'Failed to create follow' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const follower = searchParams.get('follower');
    const following = searchParams.get('following');

    if (follower && following) {
      await Follow.deleteOne({ follower, following });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
  } catch (error) {
    console.error('Error deleting follow:', error);
    return NextResponse.json({ error: 'Failed to delete follow' }, { status: 500 });
  }
}
