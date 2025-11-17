import express from 'express';
import { AdminMetrics } from '../models/AdminMetrics';

const router = express.Router();

// Get or create admin metrics
router.get('/:adminAddress', async (req, res) => {
  try {
    const { adminAddress } = req.params;

    let metrics = await AdminMetrics.findOne({ adminAddress });

    if (!metrics) {
      // Create default metrics if doesn't exist
      metrics = new AdminMetrics({
        adminAddress,
        adminName: 'Admin',
        role: 'super_admin',
      });
      await metrics.save();
    }

    res.json({ metrics });
  } catch (error) {
    console.error('Error fetching admin metrics:', error);
    res.status(500).json({ error: 'Failed to fetch admin metrics' });
  }
});

// Record liquidity provision
router.post('/:adminAddress/liquidity/add', async (req, res) => {
  try {
    const { adminAddress } = req.params;
    const { marketId, marketStatement, amount } = req.body;

    if (!marketId || !amount) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    let metrics = await AdminMetrics.findOne({ adminAddress });

    if (!metrics) {
      metrics = new AdminMetrics({
        adminAddress,
        adminName: 'Admin',
        role: 'super_admin',
      });
    }

    metrics.liquidityProvisions.push({
      marketId,
      marketStatement,
      amount,
      providedAt: new Date(),
      currentValue: amount,
      profitLoss: 0,
      isWithdrawn: false,
    });

    metrics.totalLiquidityProvided += amount;
    metrics.activeLiquidity += amount;

    await metrics.save();

    res.json({ success: true, metrics });
  } catch (error) {
    console.error('Error adding liquidity:', error);
    res.status(500).json({ error: 'Failed to add liquidity' });
  }
});

// Record liquidity withdrawal
router.post('/:adminAddress/liquidity/withdraw', async (req, res) => {
  try {
    const { adminAddress } = req.params;
    const { marketId, finalValue } = req.body;

    const metrics = await AdminMetrics.findOne({ adminAddress });

    if (!metrics) {
      return res.status(404).json({ error: 'Admin metrics not found' });
    }

    const provision = metrics.liquidityProvisions.find(
      (p) => p.marketId === marketId && !p.isWithdrawn
    );

    if (!provision) {
      return res.status(404).json({ error: 'Liquidity provision not found' });
    }

    provision.isWithdrawn = true;
    provision.withdrawnAt = new Date();
    provision.currentValue = finalValue;
    provision.profitLoss = finalValue - provision.amount;

    metrics.activeLiquidity -= provision.amount;
    metrics.realizedProfitLoss += provision.profitLoss;
    metrics.totalProfitLoss += provision.profitLoss;

    await metrics.save();

    res.json({ success: true, metrics });
  } catch (error) {
    console.error('Error withdrawing liquidity:', error);
    res.status(500).json({ error: 'Failed to withdraw liquidity' });
  }
});

// Record trading fee
router.post('/:adminAddress/fees/add', async (req, res) => {
  try {
    const { adminAddress } = req.params;
    const { marketId, feeAmount, transactionDigest } = req.body;

    if (!marketId || !feeAmount || !transactionDigest) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    let metrics = await AdminMetrics.findOne({ adminAddress });

    if (!metrics) {
      metrics = new AdminMetrics({
        adminAddress,
        adminName: 'Admin',
        role: 'super_admin',
      });
    }

    metrics.tradingFees.push({
      marketId,
      feeAmount,
      collectedAt: new Date(),
      transactionDigest,
    });

    metrics.totalFeesGenerated += feeAmount;

    // Update monthly stats
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    let monthStat = metrics.monthlyStats.find((s) => s.month === currentMonth);
    if (!monthStat) {
      metrics.monthlyStats.push({
        month: currentMonth,
        liquidityProvided: 0,
        feesGenerated: feeAmount,
        marketsCreated: 0,
        profitLoss: 0,
      });
    } else {
      monthStat.feesGenerated += feeAmount;
    }

    await metrics.save();

    res.json({ success: true, metrics });
  } catch (error) {
    console.error('Error adding fee:', error);
    res.status(500).json({ error: 'Failed to add fee' });
  }
});

// Increment market created count
router.post('/:adminAddress/markets/created', async (req, res) => {
  try {
    const { adminAddress } = req.params;

    let metrics = await AdminMetrics.findOne({ adminAddress });

    if (!metrics) {
      metrics = new AdminMetrics({
        adminAddress,
        adminName: 'Admin',
        role: 'super_admin',
      });
    }

    metrics.marketsCreated += 1;
    metrics.activeMarkets += 1;

    await metrics.save();

    res.json({ success: true, metrics });
  } catch (error) {
    console.error('Error incrementing market count:', error);
    res.status(500).json({ error: 'Failed to increment market count' });
  }
});

// Update market status (resolved)
router.post('/:adminAddress/markets/resolved', async (req, res) => {
  try {
    const { adminAddress } = req.params;

    const metrics = await AdminMetrics.findOne({ adminAddress });

    if (!metrics) {
      return res.status(404).json({ error: 'Admin metrics not found' });
    }

    if (metrics.activeMarkets > 0) {
      metrics.activeMarkets -= 1;
    }
    metrics.resolvedMarkets += 1;

    await metrics.save();

    res.json({ success: true, metrics });
  } catch (error) {
    console.error('Error updating market status:', error);
    res.status(500).json({ error: 'Failed to update market status' });
  }
});

// Get monthly stats
router.get('/:adminAddress/monthly-stats', async (req, res) => {
  try {
    const { adminAddress } = req.params;
    const { months = 12 } = req.query;

    const metrics = await AdminMetrics.findOne({ adminAddress });

    if (!metrics) {
      return res.status(404).json({ error: 'Admin metrics not found' });
    }

    const recentStats = metrics.monthlyStats
      .sort((a, b) => b.month.localeCompare(a.month))
      .slice(0, Number(months));

    res.json({ monthlyStats: recentStats });
  } catch (error) {
    console.error('Error fetching monthly stats:', error);
    res.status(500).json({ error: 'Failed to fetch monthly stats' });
  }
});

// Get summary stats
router.get('/:adminAddress/summary', async (req, res) => {
  try {
    const { adminAddress } = req.params;

    const metrics = await AdminMetrics.findOne({ adminAddress });

    if (!metrics) {
      return res.status(404).json({ error: 'Admin metrics not found' });
    }

    const summary = {
      liquidity: {
        total: metrics.totalLiquidityProvided,
        active: metrics.activeLiquidity,
        provisions: metrics.liquidityProvisions.length,
      },
      profitLoss: {
        total: metrics.totalProfitLoss,
        realized: metrics.realizedProfitLoss,
        unrealized: metrics.unrealizedProfitLoss,
      },
      fees: {
        total: metrics.totalFeesGenerated,
        thisMonth: metrics.feesCollectedThisMonth,
        thisYear: metrics.feesCollectedThisYear,
        transactions: metrics.tradingFees.length,
      },
      markets: {
        created: metrics.marketsCreated,
        active: metrics.activeMarkets,
        resolved: metrics.resolvedMarkets,
        totalVolume: metrics.totalVolumeGenerated,
      },
      oracle: metrics.oracleStats,
      risk: metrics.riskMetrics,
    };

    res.json({ summary });
  } catch (error) {
    console.error('Error fetching summary:', error);
    res.status(500).json({ error: 'Failed to fetch summary' });
  }
});

export default router;
