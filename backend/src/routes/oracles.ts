import express from 'express';
import { Oracle } from '../models/Oracle';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Get all oracles (with optional filters)
router.get('/', async (req, res) => {
  try {
    const { type, isActive, sortBy = 'trust' } = req.query;

    const query: any = {};
    if (type) query.type = type;
    if (isActive !== undefined) query.isActive = isActive === 'true';

    let sort: any = {};
    switch (sortBy) {
      case 'trust':
        sort = { trustScore: -1 };
        break;
      case 'accuracy':
        sort = { accuracyRate: -1 };
        break;
      case 'resolutions':
        sort = { totalResolutions: -1 };
        break;
      default:
        sort = { createdAt: -1 };
    }

    const oracles = await Oracle.find(query).sort(sort);

    res.json({
      oracles: oracles.map((o) => ({
        oracleId: o.oracleId,
        name: o.name,
        type: o.type,
        address: o.address,
        description: o.description,
        isActive: o.isActive,
        trustScore: o.trustScore,
        accuracyRate: o.accuracyRate,
        totalResolutions: o.totalResolutions,
        correctResolutions: o.correctResolutions,
        specializations: o.specializations,
        permissions: o.permissions,
        metrics: o.metrics,
      })),
      count: oracles.length,
    });
  } catch (error) {
    console.error('Error fetching oracles:', error);
    res.status(500).json({ error: 'Failed to fetch oracles' });
  }
});

// Get active oracles for a market
router.get('/active', async (req, res) => {
  try {
    const { category } = req.query;

    const query: any = { isActive: true };

    // If category specified, find oracles specialized in that category
    if (category) {
      query.specializations = category;
    }

    const oracles = await Oracle.find(query)
      .sort({ trustScore: -1 })
      .limit(10);

    res.json({
      oracles: oracles.map((o) => ({
        oracleId: o.oracleId,
        name: o.name,
        type: o.type,
        address: o.address,
        trustScore: o.trustScore,
        accuracyRate: o.accuracyRate,
      })),
    });
  } catch (error) {
    console.error('Error fetching active oracles:', error);
    res.status(500).json({ error: 'Failed to fetch active oracles' });
  }
});

// Get oracle by ID
router.get('/:oracleId', async (req, res) => {
  try {
    const { oracleId } = req.params;

    const oracle = await Oracle.findOne({ oracleId });

    if (!oracle) {
      return res.status(404).json({ error: 'Oracle not found' });
    }

    res.json({ oracle });
  } catch (error) {
    console.error('Error fetching oracle:', error);
    res.status(500).json({ error: 'Failed to fetch oracle' });
  }
});

// Create new oracle (admin only)
router.post('/create', async (req, res) => {
  try {
    const {
      name,
      type,
      address,
      description,
      aiModel,
      apiEndpoint,
      specializations,
      adminUser,
      permissions,
      stakeAmount,
    } = req.body;

    // Validate required fields
    if (!name || !type || !address) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Check if oracle with this address already exists
    const existing = await Oracle.findOne({ address });
    if (existing) {
      return res.status(400).json({ error: 'Oracle with this address already exists' });
    }

    const oracle = new Oracle({
      oracleId: uuidv4(),
      name,
      type,
      address,
      description,
      aiModel,
      apiEndpoint,
      specializations: specializations || [],
      adminUser,
      permissions: permissions || {
        canResolveMarkets: true,
        canDecryptOrders: true,
        canCreateMarkets: false,
        canManageOracles: false,
      },
      stakes: {
        amount: stakeAmount || 0,
      },
      isActive: true,
    });

    await oracle.save();

    res.json({
      success: true,
      oracle: {
        oracleId: oracle.oracleId,
        name: oracle.name,
        type: oracle.type,
        address: oracle.address,
      },
    });
  } catch (error) {
    console.error('Error creating oracle:', error);
    res.status(500).json({ error: 'Failed to create oracle' });
  }
});

// Update oracle (admin only)
router.put('/:oracleId', async (req, res) => {
  try {
    const { oracleId } = req.params;
    const updates = req.body;

    // Don't allow updating certain fields directly
    delete updates.oracleId;
    delete updates.address;
    delete updates.totalResolutions;
    delete updates.correctResolutions;
    delete updates.accuracyRate;

    const oracle = await Oracle.findOneAndUpdate(
      { oracleId },
      { $set: updates },
      { new: true }
    );

    if (!oracle) {
      return res.status(404).json({ error: 'Oracle not found' });
    }

    res.json({ success: true, oracle });
  } catch (error) {
    console.error('Error updating oracle:', error);
    res.status(500).json({ error: 'Failed to update oracle' });
  }
});

// Deactivate oracle (admin only)
router.post('/:oracleId/deactivate', async (req, res) => {
  try {
    const { oracleId } = req.params;

    const oracle = await Oracle.findOneAndUpdate(
      { oracleId },
      { $set: { isActive: false } },
      { new: true }
    );

    if (!oracle) {
      return res.status(404).json({ error: 'Oracle not found' });
    }

    res.json({ success: true, message: 'Oracle deactivated' });
  } catch (error) {
    console.error('Error deactivating oracle:', error);
    res.status(500).json({ error: 'Failed to deactivate oracle' });
  }
});

// Activate oracle (admin only)
router.post('/:oracleId/activate', async (req, res) => {
  try {
    const { oracleId } = req.params;

    const oracle = await Oracle.findOneAndUpdate(
      { oracleId },
      { $set: { isActive: true } },
      { new: true }
    );

    if (!oracle) {
      return res.status(404).json({ error: 'Oracle not found' });
    }

    res.json({ success: true, message: 'Oracle activated' });
  } catch (error) {
    console.error('Error activating oracle:', error);
    res.status(500).json({ error: 'Failed to activate oracle' });
  }
});

// Update oracle metrics after resolution
router.post('/:oracleId/update-metrics', async (req, res) => {
  try {
    const { oracleId } = req.params;
    const { correct, responseTime, feesEarned } = req.body;

    const oracle = await Oracle.findOne({ oracleId });

    if (!oracle) {
      return res.status(404).json({ error: 'Oracle not found' });
    }

    // Update resolution counts
    oracle.totalResolutions += 1;
    if (correct) {
      oracle.correctResolutions += 1;
    }

    // Update response time (moving average)
    if (responseTime) {
      oracle.averageResponseTime =
        (oracle.averageResponseTime * (oracle.totalResolutions - 1) + responseTime) /
        oracle.totalResolutions;
    }

    // Update fees earned
    if (feesEarned) {
      oracle.metrics.totalFeesEarned += feesEarned;
    }

    oracle.metrics.totalMarketsResolved += 1;
    oracle.metrics.lastActiveAt = new Date();

    // Update trust score based on accuracy
    const accuracyRate = (oracle.correctResolutions / oracle.totalResolutions) * 100;
    oracle.trustScore = Math.min(100, Math.max(0, accuracyRate));

    await oracle.save();

    res.json({ success: true, oracle });
  } catch (error) {
    console.error('Error updating oracle metrics:', error);
    res.status(500).json({ error: 'Failed to update oracle metrics' });
  }
});

// Get oracle stats
router.get('/:oracleId/stats', async (req, res) => {
  try {
    const { oracleId } = req.params;

    const oracle = await Oracle.findOne({ oracleId });

    if (!oracle) {
      return res.status(404).json({ error: 'Oracle not found' });
    }

    res.json({
      oracleId: oracle.oracleId,
      name: oracle.name,
      type: oracle.type,
      stats: {
        trustScore: oracle.trustScore,
        totalResolutions: oracle.totalResolutions,
        correctResolutions: oracle.correctResolutions,
        accuracyRate: oracle.accuracyRate,
        averageResponseTime: oracle.averageResponseTime,
        totalFeesEarned: oracle.metrics.totalFeesEarned,
        marketsResolved: oracle.metrics.totalMarketsResolved,
        lastActiveAt: oracle.metrics.lastActiveAt,
      },
    });
  } catch (error) {
    console.error('Error fetching oracle stats:', error);
    res.status(500).json({ error: 'Failed to fetch oracle stats' });
  }
});

export default router;
