import express from 'express';
import { Referral } from '../models/Referral';
import { User } from '../models/User';
import { Trade } from '../models/Trade';
import crypto from 'crypto';

const router = express.Router();

// Generate unique referral code for a user
router.post('/generate-code', async (req, res) => {
  try {
    const { address } = req.body;

    if (!address) {
      return res.status(400).json({ error: 'Address required' });
    }

    // Check if user already has a code
    const user = await User.findOne({ address });
    if (user?.referralCode) {
      return res.json({ referralCode: user.referralCode });
    }

    // Generate unique 8-character code
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();

    // Update or create user with referral code
    await User.findOneAndUpdate(
      { address },
      { $set: { referralCode: code } },
      { upsert: true, new: true }
    );

    res.json({ referralCode: code });
  } catch (error) {
    console.error('Error generating referral code:', error);
    res.status(500).json({ error: 'Failed to generate referral code' });
  }
});

// Get user's referral code
router.get('/code/:address', async (req, res) => {
  try {
    const { address } = req.params;

    const user = await User.findOne({ address });

    if (!user?.referralCode) {
      return res.status(404).json({ error: 'No referral code found' });
    }

    res.json({ referralCode: user.referralCode });
  } catch (error) {
    console.error('Error fetching referral code:', error);
    res.status(500).json({ error: 'Failed to fetch referral code' });
  }
});

// Use a referral code (referee signs up)
router.post('/use-code', async (req, res) => {
  try {
    const { referralCode, refereeAddress } = req.body;

    if (!referralCode || !refereeAddress) {
      return res.status(400).json({ error: 'Referral code and address required' });
    }

    // Find referrer by code
    const referrer = await User.findOne({ referralCode });
    if (!referrer) {
      return res.status(404).json({ error: 'Invalid referral code' });
    }

    // Check if referee already used a code
    const existing = await Referral.findOne({ referee: refereeAddress });
    if (existing) {
      return res.status(400).json({ error: 'You have already used a referral code' });
    }

    // Can't refer yourself
    if (referrer.address === refereeAddress) {
      return res.status(400).json({ error: 'Cannot use your own referral code' });
    }

    // Create referral
    const referral = new Referral({
      referrer: referrer.address,
      referee: refereeAddress,
      referralCode,
      status: 'pending',
      rewards: {
        referrerEarned: 0,
        refereeEarned: 0,
      },
    });

    await referral.save();

    res.json({
      message: 'Referral code applied successfully',
      referral,
    });
  } catch (error) {
    console.error('Error using referral code:', error);
    res.status(500).json({ error: 'Failed to use referral code' });
  }
});

// Get referral stats for a user
router.get('/stats/:address', async (req, res) => {
  try {
    const { address } = req.params;

    const [referrals, totalReferrals, activeReferrals, totalEarned] = await Promise.all([
      Referral.find({ referrer: address }).sort({ createdAt: -1 }).lean(),
      Referral.countDocuments({ referrer: address }),
      Referral.countDocuments({ referrer: address, status: 'active' }),
      Referral.aggregate([
        { $match: { referrer: address } },
        {
          $group: {
            _id: null,
            total: { $sum: '$rewards.referrerEarned' },
          },
        },
      ]),
    ]);

    // Enrich referrals with referee data
    const enrichedReferrals = await Promise.all(
      referrals.map(async (ref) => {
        const [refereeUser, refereeTrades] = await Promise.all([
          User.findOne({ address: ref.referee }).lean(),
          Trade.countDocuments({ trader: ref.referee }),
        ]);

        return {
          ...ref,
          refereeUsername: refereeUser?.username,
          refereeTrades,
        };
      })
    );

    res.json({
      totalReferrals,
      activeReferrals,
      totalEarned: totalEarned[0]?.total || 0,
      referrals: enrichedReferrals,
    });
  } catch (error) {
    console.error('Error fetching referral stats:', error);
    res.status(500).json({ error: 'Failed to fetch referral stats' });
  }
});

// Process referee's first trade (activate referral and distribute rewards)
router.post('/activate', async (req, res) => {
  try {
    const { refereeAddress, tradeAmount } = req.body;

    if (!refereeAddress || !tradeAmount) {
      return res.status(400).json({ error: 'Referee address and trade amount required' });
    }

    // Find pending referral
    const referral = await Referral.findOne({
      referee: refereeAddress,
      status: 'pending',
    });

    if (!referral) {
      return res.status(404).json({ error: 'No pending referral found' });
    }

    // Calculate rewards (5% of first trade for referrer, 2.5% for referee)
    const referrerReward = tradeAmount * 0.05;
    const refereeReward = tradeAmount * 0.025;

    // Update referral
    referral.status = 'active';
    referral.rewards.referrerEarned = referrerReward;
    referral.rewards.refereeEarned = refereeReward;
    referral.refereeFirstTrade = new Date();

    await referral.save();

    // Update user balances (this would integrate with smart contract in production)
    await Promise.all([
      User.findOneAndUpdate(
        { address: referral.referrer },
        { $inc: { referralEarnings: referrerReward } }
      ),
      User.findOneAndUpdate(
        { address: refereeAddress },
        { $inc: { referralEarnings: refereeReward } }
      ),
    ]);

    res.json({
      message: 'Referral activated successfully',
      referrerReward,
      refereeReward,
      referral,
    });
  } catch (error) {
    console.error('Error activating referral:', error);
    res.status(500).json({ error: 'Failed to activate referral' });
  }
});

// Get leaderboard of top referrers
router.get('/leaderboard', async (req, res) => {
  try {
    const { limit = 20 } = req.query;

    const topReferrers = await Referral.aggregate([
      {
        $group: {
          _id: '$referrer',
          totalReferrals: { $sum: 1 },
          activeReferrals: {
            $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] },
          },
          totalEarned: { $sum: '$rewards.referrerEarned' },
        },
      },
      { $sort: { totalReferrals: -1 } },
      { $limit: Number(limit) },
    ]);

    // Enrich with user data
    const enrichedLeaderboard = await Promise.all(
      topReferrers.map(async (entry) => {
        const user = await User.findOne({ address: entry._id }).lean();
        return {
          address: entry._id,
          username: user?.username,
          totalReferrals: entry.totalReferrals,
          activeReferrals: entry.activeReferrals,
          totalEarned: entry.totalEarned,
        };
      })
    );

    res.json({ leaderboard: enrichedLeaderboard });
  } catch (error) {
    console.error('Error fetching referral leaderboard:', error);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

export default router;
