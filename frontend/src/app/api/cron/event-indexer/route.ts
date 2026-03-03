import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { EventIndexer } from '@/lib/services/EventIndexer';
import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // Allow longer timeout for indexing

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await connectToDatabase();
    
    const packageId = process.env.PACKAGE_ID;
    const rpcUrl = process.env.SUI_RPC_URL || getFullnodeUrl('testnet');

    if (!packageId) {
      return NextResponse.json({
        status: 'skipped',
        reason: 'PACKAGE_ID not configured',
      });
    }

    const client = new SuiClient({ url: rpcUrl });
    // Default polling interval ignored since we use processAllEventsOnce
    const indexer = new EventIndexer(client, packageId);

    const results = await indexer.processAllEventsOnce();

    return NextResponse.json({
      status: 'ok',
      eventsProcessed: results.length,
      timestamp: Date.now(),
    });
  } catch (error) {
    console.error('[Cron] Event indexer error:', error);
    return NextResponse.json(
      { error: 'Failed to process events' },
      { status: 500 }
    );
  }
}
