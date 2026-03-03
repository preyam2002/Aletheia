import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Oracle } from '@/lib/models/Oracle';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const address = searchParams.get('address');

    const query = address ? { oracleAddress: address } : {};
    const oracles = await Oracle.find(query).sort({ createdAt: -1 });

    return NextResponse.json(oracles);
  } catch (error) {
    console.error('Error fetching oracles:', error);
    return NextResponse.json({ error: 'Failed to fetch oracles' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();

    const oracle = new Oracle(body);
    await oracle.save();

    return NextResponse.json(oracle, { status: 201 });
  } catch (error) {
    console.error('Error creating oracle:', error);
    return NextResponse.json({ error: 'Failed to create oracle' }, { status: 500 });
  }
}
