import express from 'express';
import { Follow } from '../models/Follow';
import { Activity } from '../models/Activity';
import Trade from '../models/Trade';
import type { ITrade } from '../models/Trade';
import { User } from '../models/User';

const router = express.Router();

// Follow a trader
router.post('/follow', async (req, res) => {
  try {
    const { follower, following } = req.body;

    if (!follower || !following) {
      return res.status(400).json({ error: 'Follower and following addresses required' });
    }

    if (follower === following) {
      return res.status(400).json({ error: 'Cannot follow yourself' });
    }

    // Check if already following
    const existing = await Follow.findOne({ follower, following });
    if (existing) {
      return res.status(400).json({ error: 'Already following this trader' });
    }

    const follow = new Follow({ follower, following });
    await follow.save();

    // Create activity
    const activity = new Activity({
      trader: follower,
      type: 'follow',
      details: { followedUser: following },
      timestamp: new Date(),
    });
    await activity.save();

    res.json({ message: 'Successfully followed trader', follow });
  } catch (error) {
    console.error('Error following trader:', error);
    res.status(500).json({ error: 'Failed to follow trader' });
  }
});

// Unfollow a trader
router.post('/unfollow', async (req, res) => {
  try {
    const { follower, following } = req.body;

    if (!follower || !following) {
      return res.status(400).json({ error: 'Follower and following addresses required' });
    }

    const result = await Follow.findOneAndDelete({ follower, following });

    if (!result) {
      return res.status(404).json({ error: 'Not following this trader' });
    }

    res.json({ message: 'Successfully unfollowed trader' });
  } catch (error) {
    console.error('Error unfollowing trader:', error);
    res.status(500).json({ error: 'Failed to unfollow trader' });
  }
});

// Get followers of a trader
router.get('/followers/:address', async (req, res) => {
  try {
    const { address } = req.params;
    const { limit = 50, skip = 0 } = req.query;

    const followers = await Follow.find({ following: address })
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();

    const total = await Follow.countDocuments({ following: address });

    // Get follower stats
    const followerAddresses = followers.map(f => f.follower);
    const followerStats = await Promise.all(
      followerAddresses.map(async (addr) => {
        const trades = await Trade.countDocuments({ trader: addr });
        const user = await User.findOne({ address: addr }).lean();
        return {
          address: addr,
          username: user?.username,
          totalTrades: trades,
          followedAt: followers.find(f => f.follower === addr)?.createdAt,
        };
      })
    );

    res.json({
      followers: followerStats,
      total,
      hasMore: total > Number(skip) + followers.length,
    });
  } catch (error) {
    console.error('Error fetching followers:', error);
    res.status(500).json({ error: 'Failed to fetch followers' });
  }
});

// Get who a trader is following
router.get('/following/:address', async (req, res) => {
  try {
    const { address } = req.params;
    const { limit = 50, skip = 0 } = req.query;

    const following = await Follow.find({ follower: address })
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();

    const total = await Follow.countDocuments({ follower: address });

    // Get following stats
    const followingAddresses = following.map(f => f.following);
    const followingStats = await Promise.all(
      followingAddresses.map(async (addr) => {
        const trades = await Trade.countDocuments({ trader: addr });
        const user = await User.findOne({ address: addr }).lean();
        return {
          address: addr,
          username: user?.username,
          totalTrades: trades,
          followedAt: following.find(f => f.following === addr)?.createdAt,
        };
      })
    );

    res.json({
      following: followingStats,
      total,
      hasMore: total > Number(skip) + following.length,
    });
  } catch (error) {
    console.error('Error fetching following:', error);
    res.status(500).json({ error: 'Failed to fetch following' });
  }
});

// Check if following
router.get('/is-following', async (req, res) => {
  try {
    const { follower, following } = req.query;

    if (!follower || !following) {
      return res.status(400).json({ error: 'Both addresses required' });
    }

    const isFollowing = await Follow.exists({ follower, following });

    res.json({ isFollowing: !!isFollowing });
  } catch (error) {
    console.error('Error checking follow status:', error);
    res.status(500).json({ error: 'Failed to check follow status' });
  }
});

// Get activity feed (following + own activity)
router.get('/feed/:address', async (req, res) => {
  try {
    const { address } = req.params;
    const { limit = 50, skip = 0 } = req.query;

    // Get list of traders the user is following
    const following = await Follow.find({ follower: address }).lean();
    const followingAddresses = following.map(f => f.following);

    // Include user's own address
    const allAddresses = [address, ...followingAddresses];

    // Get activities from followed traders + self
    const activities = await Activity.find({
      trader: { $in: allAddresses },
    })
      .sort({ timestamp: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();

    const total = await Activity.countDocuments({
      trader: { $in: allAddresses },
    });

    // Enrich with user data
    const enrichedActivities = await Promise.all(
      activities.map(async (activity) => {
        const user = await User.findOne({ address: activity.trader }).lean();
        return {
          ...activity,
          traderUsername: user?.username,
          isOwnActivity: activity.trader === address,
        };
      })
    );

    res.json({
      activities: enrichedActivities,
      total,
      hasMore: total > Number(skip) + activities.length,
    });
  } catch (error) {
    console.error('Error fetching feed:', error);
    res.status(500).json({ error: 'Failed to fetch feed' });
  }
});

// Get trader profile with social stats
router.get('/profile/:address', async (req, res) => {
  try {
    const { address } = req.params;

    const [user, followersCount, followingCount, totalTrades, recentActivity] = await Promise.all([
      User.findOne({ address }).lean(),
      Follow.countDocuments({ following: address }),
      Follow.countDocuments({ follower: address }),
      Trade.countDocuments({ trader: address }),
      Activity.find({ trader: address })
        .sort({ timestamp: -1 })
        .limit(10)
        .lean(),
    ]);

    // Calculate win rate and performance metrics
    const trades = await Trade.find({ trader: address }).lean();
    const profitableTrades = trades.filter((t) => {
      // This is simplified - you'd need market resolution data
      return (t as { type?: string }).type === 'SELL'; // Assuming sells are profit realization
    }).length;

    const winRate = trades.length > 0 ? (profitableTrades / trades.length) * 100 : 0;

    // Calculate total volume
    const totalVolume = trades.reduce((sum: number, trade) => {
      return sum + ((trade as { cost?: number }).cost || 0);
    }, 0);

    // Calculate average trade size
    const avgTradeSize = trades.length > 0 ? totalVolume / trades.length : 0;

    // Find most active markets
    const marketCounts: { [key: string]: number } = {};
    trades.forEach((trade) => {
      if (trade.marketId) {
        marketCounts[trade.marketId] = (marketCounts[trade.marketId] || 0) + 1;
      }
    });
    const mostActiveMarkets = Object.entries(marketCounts)
      .sort(([, a], [, b]) => (b as number) - (a as number))
      .slice(0, 5)
      .map(([marketId, count]) => ({ marketId, count }));

    // Calculate trading activity over last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const recentTrades = trades.filter((t) =>
      new Date((t as { timestamp?: number }).timestamp || 0) > thirtyDaysAgo
    ).length;

    res.json({
      address,
      username: user?.username,
      followersCount,
      followingCount,
      totalTrades,
      winRate: winRate.toFixed(2),
      totalVolume: Number(totalVolume).toFixed(2),
      avgTradeSize: avgTradeSize.toFixed(2),
      mostActiveMarkets,
      recentTradesCount: recentTrades,
      recentActivity,
      joinedAt: user?.createdAt,
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// Get recommended markets based on who user follows
router.get('/recommended-markets/:address', async (req, res) => {
  try {
    const { address } = req.params;
    const { limit = 10 } = req.query;

    // Get list of traders the user is following
    const following = await Follow.find({ follower: address }).lean();
    const followingAddresses = following.map(f => f.following);

    if (followingAddresses.length === 0) {
      return res.json({ markets: [] });
    }

    // Find markets where followed traders are active
    const recentTrades = await Trade.find({
      trader: { $in: followingAddresses },
      timestamp: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }, // Last 7 days
    })
      .sort({ timestamp: -1 })
      .limit(100)
      .lean();

    // Count trades per market
    const marketCounts: { [key: string]: { count: number; traders: Set<string> } } = {};
    recentTrades.forEach((trade: ITrade) => {
      if (trade.marketId) {
        if (!marketCounts[trade.marketId]) {
          marketCounts[trade.marketId] = { count: 0, traders: new Set() };
        }
        marketCounts[trade.marketId].count++;
        marketCounts[trade.marketId].traders.add(trade.trader);
      }
    });

    // Sort by number of unique traders and trade count
    const sortedMarkets = Object.entries(marketCounts)
      .map(([marketId, data]) => ({
        marketId,
        tradeCount: data.count,
        traderCount: data.traders.size,
      }))
      .sort((a, b) => {
        // Prioritize markets with more unique traders
        if (b.traderCount !== a.traderCount) {
          return b.traderCount - a.traderCount;
        }
        // Then by trade count
        return b.tradeCount - a.tradeCount;
      })
      .slice(0, Number(limit));

    res.json({ markets: sortedMarkets });
  } catch (error) {
    console.error('Error fetching recommended markets:', error);
    res.status(500).json({ error: 'Failed to fetch recommended markets' });
  }
});

// Get suggested traders to follow
router.get('/suggested-traders/:address', async (req, res) => {
  try {
    const { address } = req.params;
    const { limit = 10 } = req.query;

    // Get who the user is already following
    const alreadyFollowing = await Follow.find({ follower: address }).lean();
    const followingAddresses = alreadyFollowing.map(f => f.following);
    followingAddresses.push(address); // Don't suggest yourself

    // Find traders who are followed by people you follow (2nd degree connections)
    const secondDegreeFollows = await Follow.find({
      follower: { $in: followingAddresses },
      following: { $nin: followingAddresses }, // Not already following
    }).lean();

    // Count how many of your follows follow each trader
    const connectionCounts: { [key: string]: number } = {};
    secondDegreeFollows.forEach((follow) => {
      connectionCounts[follow.following] = (connectionCounts[follow.following] || 0) + 1;
    });

    // Get suggested traders sorted by connection count
    let suggestedAddresses = Object.entries(connectionCounts)
      .sort(([, a], [, b]) => (b as number) - (a as number))
      .map(([addr]) => addr)
      .slice(0, Number(limit) * 2); // Get extra in case some don't have stats

    // If not enough 2nd degree connections, fill with top traders
    if (suggestedAddresses.length < Number(limit)) {
      const topByFollowers = await Follow.aggregate([
        {
          $group: {
            _id: '$following',
            followerCount: { $sum: 1 },
          },
        },
        { $sort: { followerCount: -1 } },
        { $limit: Number(limit) * 2 },
      ]);

      const topAddresses = topByFollowers
        .map((t: { _id: string }) => t._id)
        .filter((addr: string) => !followingAddresses.includes(addr) && !suggestedAddresses.includes(addr));

      suggestedAddresses = [...suggestedAddresses, ...topAddresses].slice(0, Number(limit) * 2);
    }

    // Enrich with trader data
    const enrichedTraders = await Promise.all(
      suggestedAddresses.slice(0, Number(limit)).map(async (traderAddress: string) => {
        const [user, followersCount, followingCount, totalTrades] = await Promise.all([
          User.findOne({ address: traderAddress }).lean(),
          Follow.countDocuments({ following: traderAddress }),
          Follow.countDocuments({ follower: traderAddress }),
          Trade.countDocuments({ trader: traderAddress }),
        ]);

        return {
          address: traderAddress,
          username: user?.username,
          followersCount,
          followingCount,
          totalTrades,
          mutualConnections: connectionCounts[traderAddress] || 0,
        };
      })
    );

    // Filter out traders with no activity
    const activeTraders = enrichedTraders.filter(t => t.totalTrades > 0 || t.followersCount > 0);

    res.json({ traders: activeTraders });
  } catch (error) {
    console.error('Error fetching suggested traders:', error);
    res.status(500).json({ error: 'Failed to fetch suggested traders' });
  }
});

// Get top traders (by followers)
router.get('/top-traders', async (req, res) => {
  try {
    const { limit = 20 } = req.query;

    // Aggregate followers count
    const topByFollowers = await Follow.aggregate([
      {
        $group: {
          _id: '$following',
          followersCount: { $sum: 1 },
        },
      },
      { $sort: { followersCount: -1 } },
      { $limit: Number(limit) },
    ]);

    // Enrich with user and trade data
    const enrichedTraders = await Promise.all(
      topByFollowers.map(async (trader) => {
        const [user, trades] = await Promise.all([
          User.findOne({ address: trader._id }).lean(),
          Trade.countDocuments({ trader: trader._id }),
        ]);

        return {
          address: trader._id,
          username: user?.username,
          followersCount: trader.followersCount,
          totalTrades: trades,
        };
      })
    );

    res.json({ topTraders: enrichedTraders });
  } catch (error) {
    console.error('Error fetching top traders:', error);
    res.status(500).json({ error: 'Failed to fetch top traders' });
  }
});

// Search traders by address or username
router.get('/search', async (req, res) => {
  try {
    const { query, limit = 20 } = req.query;

    if (!query || typeof query !== 'string') {
      return res.status(400).json({ error: 'Search query required' });
    }

    const searchTerm = query.toLowerCase();

    // Find users by address or username (case-insensitive)
    const users = await User.find({
      $or: [
        { address: { $regex: searchTerm, $options: 'i' } },
        { username: { $regex: searchTerm, $options: 'i' } },
      ],
    })
      .limit(Number(limit))
      .lean();

    // If no users found by exact match, find traders who have made trades
    let traders = users.map((u) => u.address);

    if (traders.length === 0) {
      // Fallback: get all unique traders from trades
      const allTraders = await Trade.distinct('trader');
      traders = allTraders.filter((addr) =>
        addr.toLowerCase().includes(searchTerm)
      ).slice(0, Number(limit));
    }

    // Enrich with stats
    const enrichedTraders = await Promise.all(
      traders.map(async (address) => {
        const [user, tradesCount, followersCount, followingCount] = await Promise.all([
          User.findOne({ address }).lean(),
          Trade.countDocuments({ trader: address }),
          Follow.countDocuments({ following: address }),
          Follow.countDocuments({ follower: address }),
        ]);

        return {
          address,
          username: user?.username,
          totalTrades: tradesCount,
          followersCount,
          followingCount,
        };
      })
    );

    res.json({ traders: enrichedTraders });
  } catch (error) {
    console.error('Error searching traders:', error);
    res.status(500).json({ error: 'Failed to search traders' });
  }
});

export default router;
