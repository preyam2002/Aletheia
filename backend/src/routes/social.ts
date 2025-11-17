import express from 'express';
import { Follow } from '../models/Follow';
import { Activity } from '../models/Activity';
import Trade from '../models/Trade';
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

    // Calculate win rate
    const trades = await Trade.find({ trader: address }).lean();
    const profitableTrades = trades.filter((t: any) => {
      // This is simplified - you'd need market resolution data
      return t.type === 'SELL'; // Assuming sells are profit realization
    }).length;

    const winRate = trades.length > 0 ? (profitableTrades / trades.length) * 100 : 0;

    res.json({
      address,
      username: user?.username,
      followersCount,
      followingCount,
      totalTrades,
      winRate: winRate.toFixed(2),
      recentActivity,
      joinedAt: user?.createdAt,
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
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

export default router;
