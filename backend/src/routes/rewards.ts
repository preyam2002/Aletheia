import express from 'express';
import Reward from '../models/Reward';
import Trade from '../models/Trade';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Base reward rates (in smallest SUI units)
const REWARD_RATES = {
  LIQUIDITY_MINING_PER_DAY: 1_000_000_000, // 1 SUI per day per 100 SUI liquidity
  TRADING_VOLUME_MULTIPLIER: 0.001, // 0.1% of trading volume
  MARKET_CREATION: 5_000_000_000, // 5 SUI for creating a market
  REFERRAL: 2_000_000_000, // 2 SUI per referral
  EARLY_ADOPTER: 10_000_000_000, // 10 SUI for early adopters
};

// Get user's rewards
router.get('/user/:address', async (req, res) => {
  try {
    const { address } = req.params;
    const { status, type } = req.query;

    const query: Record<string, unknown> = { userAddress: address };

    if (status) {
      query.status = status;
    }

    if (type) {
      query.rewardType = type;
    }

    const rewards = await Reward.find(query).sort({ earnedAt: -1 });

    // Calculate totals
    const totalEarned = rewards.reduce((sum, r) => sum + r.amount, 0);
    const totalClaimable = rewards
      .filter((r) => r.status === 'claimable')
      .reduce((sum, r) => sum + r.amount, 0);
    const totalClaimed = rewards
      .filter((r) => r.status === 'claimed')
      .reduce((sum, r) => sum + r.amount, 0);

    res.json({
      rewards,
      summary: {
        totalEarned,
        totalClaimable,
        totalClaimed,
      },
    });
  } catch (error) {
    console.error('Error fetching user rewards:', error);
    res.status(500).json({ error: 'Failed to fetch user rewards' });
  }
});

// Get reward summary by type
router.get('/user/:address/summary', async (req, res) => {
  try {
    const { address } = req.params;

    const summary = await Reward.aggregate([
      { $match: { userAddress: address } },
      {
        $group: {
          _id: '$rewardType',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
          claimable: {
            $sum: {
              $cond: [{ $eq: ['$status', 'claimable'] }, '$amount', 0],
            },
          },
        },
      },
      {
        $project: {
          rewardType: '$_id',
          totalAmount: 1,
          count: 1,
          claimable: 1,
          _id: 0,
        },
      },
    ]);

    res.json(summary);
  } catch (error) {
    console.error('Error fetching reward summary:', error);
    res.status(500).json({ error: 'Failed to fetch reward summary' });
  }
});

// Claim rewards
router.post('/claim', async (req, res) => {
  try {
    const { userAddress, rewardIds } = req.body;

    if (!userAddress || !rewardIds || !Array.isArray(rewardIds)) {
      return res.status(400).json({ error: 'Invalid request' });
    }

    // Find claimable rewards
    const rewards = await Reward.find({
      rewardId: { $in: rewardIds },
      userAddress,
      status: 'claimable',
    });

    if (rewards.length === 0) {
      return res.status(404).json({ error: 'No claimable rewards found' });
    }

    // Update status to claimed
    const now = Date.now();
    await Reward.updateMany(
      {
        rewardId: { $in: rewards.map((r) => r.rewardId) },
      },
      {
        $set: {
          status: 'claimed',
          claimedAt: now,
        },
      }
    );

    const totalClaimed = rewards.reduce((sum, r) => sum + r.amount, 0);

    res.json({
      success: true,
      claimedRewards: rewards.length,
      totalAmount: totalClaimed,
    });
  } catch (error) {
    console.error('Error claiming rewards:', error);
    res.status(500).json({ error: 'Failed to claim rewards' });
  }
});

// Calculate and award liquidity mining rewards (called by cron job or manually)
router.post('/calculate/liquidity-mining', async (req, res) => {
  try {
    const { marketId, days = 1 } = req.body;

    // Get all trades in the specified market
    const cutoffTime = Date.now() - days * 24 * 60 * 60 * 1000;

    const query: Record<string, unknown> = { timestamp: { $gte: cutoffTime } };
    if (marketId) {
      query.marketId = marketId;
    }

    // Calculate liquidity provided by each user
    const liquidityProviders = await Trade.aggregate([
      { $match: query },
      {
        $group: {
          _id: '$trader',
          totalVolume: { $sum: '$cost' },
          tradeCount: { $sum: 1 },
        },
      },
      {
        $project: {
          userAddress: '$_id',
          totalVolume: 1,
          tradeCount: 1,
          _id: 0,
        },
      },
    ]);

    const rewardsCreated = [];

    // Award rewards based on liquidity provided
    for (const provider of liquidityProviders) {
      const rewardAmount = Math.floor(
        (provider.totalVolume / 100_000_000_000) * REWARD_RATES.LIQUIDITY_MINING_PER_DAY * days
      );

      if (rewardAmount > 0) {
        const reward = new Reward({
          rewardId: uuidv4(),
          userAddress: provider.userAddress,
          marketId,
          rewardType: 'liquidity_mining',
          amount: rewardAmount,
          status: 'claimable',
          earnedAt: Date.now(),
          metadata: {
            liquidityProvided: provider.totalVolume,
            multiplier: days,
          },
        });

        await reward.save();
        rewardsCreated.push(reward);
      }
    }

    res.json({
      success: true,
      rewardsCreated: rewardsCreated.length,
      totalAmount: rewardsCreated.reduce((sum, r) => sum + r.amount, 0),
    });
  } catch (error) {
    console.error('Error calculating liquidity mining rewards:', error);
    res.status(500).json({ error: 'Failed to calculate rewards' });
  }
});

// Award trading volume rewards
router.post('/calculate/trading-volume', async (req, res) => {
  try {
    const { days = 1 } = req.body;

    const cutoffTime = Date.now() - days * 24 * 60 * 60 * 1000;

    // Get trading volume by user
    const traders = await Trade.aggregate([
      { $match: { timestamp: { $gte: cutoffTime } } },
      {
        $group: {
          _id: '$trader',
          totalVolume: { $sum: '$cost' },
          tradeCount: { $sum: 1 },
        },
      },
    ]);

    const rewardsCreated = [];

    for (const trader of traders) {
      const rewardAmount = Math.floor(
        trader.totalVolume * REWARD_RATES.TRADING_VOLUME_MULTIPLIER
      );

      if (rewardAmount > 0) {
        const reward = new Reward({
          rewardId: uuidv4(),
          userAddress: trader._id,
          rewardType: 'trading_volume',
          amount: rewardAmount,
          status: 'claimable',
          earnedAt: Date.now(),
          metadata: {
            volumeTraded: trader.totalVolume,
          },
        });

        await reward.save();
        rewardsCreated.push(reward);
      }
    }

    res.json({
      success: true,
      rewardsCreated: rewardsCreated.length,
      totalAmount: rewardsCreated.reduce((sum, r) => sum + r.amount, 0),
    });
  } catch (error) {
    console.error('Error calculating trading volume rewards:', error);
    res.status(500).json({ error: 'Failed to calculate rewards' });
  }
});

// Award market creation reward
router.post('/award/market-creation', async (req, res) => {
  try {
    const { userAddress, marketId } = req.body;

    if (!userAddress || !marketId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Check if reward already exists
    const existing = await Reward.findOne({
      userAddress,
      marketId,
      rewardType: 'market_creation',
    });

    if (existing) {
      return res.status(400).json({ error: 'Reward already awarded for this market' });
    }

    const reward = new Reward({
      rewardId: uuidv4(),
      userAddress,
      marketId,
      rewardType: 'market_creation',
      amount: REWARD_RATES.MARKET_CREATION,
      status: 'claimable',
      earnedAt: Date.now(),
    });

    await reward.save();

    res.json({
      success: true,
      reward,
    });
  } catch (error) {
    console.error('Error awarding market creation reward:', error);
    res.status(500).json({ error: 'Failed to award reward' });
  }
});

// Get rewards leaderboard
router.get('/leaderboard', async (req, res) => {
  try {
    const { limit = 100, type } = req.query;

    const matchStage: Record<string, unknown> = {};
    if (type) {
      matchStage.rewardType = type;
    }

    const leaderboard = await Reward.aggregate([
      ...(Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : []),
      {
        $group: {
          _id: '$userAddress',
          totalEarned: { $sum: '$amount' },
          totalClaimed: {
            $sum: {
              $cond: [{ $eq: ['$status', 'claimed'] }, '$amount', 0],
            },
          },
          rewardCount: { $sum: 1 },
        },
      },
      {
        $project: {
          userAddress: '$_id',
          totalEarned: 1,
          totalClaimed: 1,
          rewardCount: 1,
          _id: 0,
        },
      },
      { $sort: { totalEarned: -1 } },
      { $limit: parseInt(limit as string) },
    ]);

    res.json(leaderboard);
  } catch (error) {
    console.error('Error fetching rewards leaderboard:', error);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

// Get global rewards stats
router.get('/stats/global', async (req, res) => {
  try {
    const totalRewards = await Reward.aggregate([
      {
        $group: {
          _id: null,
          totalDistributed: { $sum: '$amount' },
          totalClaimed: {
            $sum: {
              $cond: [{ $eq: ['$status', 'claimed'] }, '$amount', 0],
            },
          },
          totalPending: {
            $sum: {
              $cond: [{ $eq: ['$status', 'claimable'] }, '$amount', 0],
            },
          },
          rewardCount: { $sum: 1 },
        },
      },
    ]);

    const uniqueRecipients = await Reward.distinct('userAddress');

    const stats = {
      totalDistributed: totalRewards[0]?.totalDistributed || 0,
      totalClaimed: totalRewards[0]?.totalClaimed || 0,
      totalPending: totalRewards[0]?.totalPending || 0,
      rewardCount: totalRewards[0]?.rewardCount || 0,
      uniqueRecipients: uniqueRecipients.length,
    };

    res.json(stats);
  } catch (error) {
    console.error('Error fetching global stats:', error);
    res.status(500).json({ error: 'Failed to fetch global stats' });
  }
});

export default router;
