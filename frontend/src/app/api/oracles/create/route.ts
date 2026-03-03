import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Oracle } from '@/lib/models/Oracle';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();

    const oracle = new Oracle({
      oracleAddress: body.oracleAddress,
      oracleName: body.oracleName,
      description: body.description,
      url: body.url,
      reputation: 0,
      totalResolutions: 0,
      successfulResolutions: 0,
      createdAt: new Date(),
    });

    await oracle.save();

    return NextResponse.json(oracle, { status: 201 });
  } catch (error) {
    console.error('Error creating oracle:', error);
    return NextResponse.json({ error: 'Failed to create oracle' }, { status: 500 });
  }
}
