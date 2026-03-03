import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import Market from '@/lib/models/Market';
import Trade from '@/lib/models/Trade';

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const path = request.nextUrl.pathname;

    if (path.includes('/trending')) {
      const limit = parseInt(searchParams.get('limit') || '10');
      const hoursAgo = parseInt(searchParams.get('hours') || '24');
      const cutoffTime = Date.now() - hoursAgo * 60 * 60 * 1000;

      const trendingData = await Trade.aggregate([
        { $match: { timestamp: { $gte: cutoffTime } } },
        {
          $group: {
            _id: '$marketId',
            totalVolume: { $sum: '$cost' },
            tradeCount: { $sum: 1 },
            lastTradeTime: { $max: '$timestamp' },
          },
        },
        { $sort: { totalVolume: -1 } },
        { $limit: limit },
      ]);

      const marketIds = trendingData.map((t) => t._id);
      const markets = await Market.find({ marketId: { $in: marketIds } });

      const trendingMarkets = markets.map((market) => {
        const trendData = trendingData.find((t) => t._id === market.marketId);
        return {
          ...market.toObject(),
          trending: {
            volume24h: trendData?.totalVolume || 0,
            tradeCount24h: trendData?.tradeCount || 0,
            lastTradeTime: trendData?.lastTradeTime || 0,
          },
        };
      });

      trendingMarkets.sort((a, b) => b.trending.volume24h - a.trending.volume24h);

      return NextResponse.json(trendingMarkets);
    }

    if (path.includes('/categories')) {
      const categoryStats = await Market.aggregate([
        {
          $group: {
            _id: '$category',
            count: { $sum: 1 },
            activeCount: {
              $sum: { $cond: [{ $eq: ['$isResolved', false] }, 1, 0] },
            },
          },
        },
        { $sort: { count: -1 } },
      ]);

      return NextResponse.json(categoryStats);
    }

    if (path.includes('/search')) {
      const q = searchParams.get('q');
      const category = searchParams.get('category');
      const type = searchParams.get('type');
      const status = searchParams.get('status');

      if (!q) {
        return NextResponse.json({ error: 'Search query required' }, { status: 400 });
      }

      const query: Record<string, unknown> = {
        statement: { $regex: q, $options: 'i' },
      };

      if (category && category !== 'all') {
        query.category = category;
      }

      if (type && type !== 'all') {
        query.marketType = type;
      }

      if (status === 'active') {
        query.isResolved = false;
        query.closeTime = { $gt: Date.now() };
      } else if (status === 'resolved') {
        query.isResolved = true;
      }

      const markets = await Market.find(query).sort({ createdAt: -1 }).limit(50);
      return NextResponse.json(markets);
    }

    if (path.includes('/hot')) {
      const limit = parseInt(searchParams.get('limit') || '10');
      const cutoffTime = Date.now() - 24 * 60 * 60 * 1000;

      const activityData = await Trade.aggregate([
        { $match: { timestamp: { $gte: cutoffTime } } },
        {
          $group: {
            _id: '$marketId',
            totalVolume: { $sum: '$cost' },
            tradeCount: { $sum: 1 },
            uniqueTraders: { $addToSet: '$trader' },
          },
        },
        {
          $addFields: {
            uniqueTraderCount: { $size: '$uniqueTraders' },
            hotScore: {
              $add: [
                { $multiply: ['$totalVolume', 0.0000001] },
                { $multiply: ['$tradeCount', 10] },
                { $multiply: ['$uniqueTraderCount', 50] },
              ],
            },
          },
        },
        { $sort: { hotScore: -1 } },
        { $limit: limit },
      ]);

      const marketIds = activityData.map((t) => t._id);
      const markets = await Market.find({
        marketId: { $in: marketIds },
        isResolved: false,
      });

      const hotMarkets = markets.map((market) => {
        const activity = activityData.find((a) => a._id === market.marketId);
        return {
          ...market.toObject(),
          hot: {
            score: activity?.hotScore || 0,
            volume24h: activity?.totalVolume || 0,
            tradeCount24h: activity?.tradeCount || 0,
            uniqueTraders24h: activity?.uniqueTraderCount || 0,
          },
        };
      });

      hotMarkets.sort((a, b) => b.hot.score - a.hot.score);

      return NextResponse.json(hotMarkets);
    }

    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch (error) {
    console.error('Error in discover route:', error);
    return NextResponse.json({ error: 'Failed to fetch data' }, { status: 500 });
  }
}
