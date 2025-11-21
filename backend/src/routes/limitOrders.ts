import express from 'express';
import LimitOrder from '../models/LimitOrder';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Create a new limit order
router.post('/create', async (req, res) => {
  try {
    const {
      marketId,
      userAddress,
      outcome,
      limitPrice,
      amount,
      orderType,
      expiresIn, // Duration in hours
    } = req.body;

    // Validation
    if (!marketId || !userAddress || !outcome || limitPrice === undefined || !amount || !orderType) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (limitPrice < 0 || limitPrice > 10000) {
      return res.status(400).json({ error: 'Limit price must be between 0 and 10000 basis points' });
    }

    if (amount <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than 0' });
    }

    if (!['yes', 'no'].includes(outcome)) {
      return res.status(400).json({ error: 'Outcome must be "yes" or "no"' });
    }

    if (!['buy', 'sell'].includes(orderType)) {
      return res.status(400).json({ error: 'Order type must be "buy" or "sell"' });
    }

    const orderId = uuidv4();
    const expiresAt = Date.now() + (expiresIn || 24) * 60 * 60 * 1000; // Default 24 hours

    const limitOrder = new LimitOrder({
      orderId,
      marketId,
      userAddress,
      outcome,
      limitPrice,
      amount,
      orderType,
      status: 'active',
      filledAmount: 0,
      createdAt: Date.now(),
      expiresAt,
      lastUpdated: Date.now(),
    });

    await limitOrder.save();

    res.status(201).json({
      success: true,
      order: limitOrder,
    });
  } catch (error) {
    console.error('Error creating limit order:', error);
    res.status(500).json({ error: 'Failed to create limit order' });
  }
});

// Get user's limit orders
router.get('/user/:address', async (req, res) => {
  try {
    const { address } = req.params;
    const { status, marketId } = req.query;

    const query: Record<string, unknown> = { userAddress: address };

    if (status) {
      query.status = status;
    }

    if (marketId) {
      query.marketId = marketId;
    }

    const orders = await LimitOrder.find(query).sort({ createdAt: -1 });

    res.json(orders);
  } catch (error) {
    console.error('Error fetching user orders:', error);
    res.status(500).json({ error: 'Failed to fetch user orders' });
  }
});

// Get limit orders for a market
router.get('/market/:marketId', async (req, res) => {
  try {
    const { marketId } = req.params;
    const { outcome, orderType, status } = req.query;

    const query: Record<string, unknown> = { marketId };

    if (outcome) {
      query.outcome = outcome;
    }

    if (orderType) {
      query.orderType = orderType;
    }

    if (status) {
      query.status = status;
    } else {
      // Default to active orders only
      query.status = 'active';
    }

    const orders = await LimitOrder.find(query)
      .sort({ limitPrice: orderType === 'buy' ? -1 : 1 }) // Highest buy orders first, lowest sell orders first
      .limit(100);

    res.json(orders);
  } catch (error) {
    console.error('Error fetching market orders:', error);
    res.status(500).json({ error: 'Failed to fetch market orders' });
  }
});

// Get order book for a market (grouped by price levels)
router.get('/market/:marketId/orderbook', async (req, res) => {
  try {
    const { marketId } = req.params;

    // Get active buy orders grouped by price
    const buyOrders = await LimitOrder.aggregate([
      {
        $match: {
          marketId,
          orderType: 'buy',
          status: 'active',
          expiresAt: { $gt: Date.now() },
        },
      },
      {
        $group: {
          _id: '$limitPrice',
          totalAmount: { $sum: { $subtract: ['$amount', '$filledAmount'] } },
          orderCount: { $sum: 1 },
        },
      },
      {
        $sort: { _id: -1 }, // Highest buy prices first
      },
      {
        $limit: 20,
      },
    ]);

    // Get active sell orders grouped by price
    const sellOrders = await LimitOrder.aggregate([
      {
        $match: {
          marketId,
          orderType: 'sell',
          status: 'active',
          expiresAt: { $gt: Date.now() },
        },
      },
      {
        $group: {
          _id: '$limitPrice',
          totalAmount: { $sum: { $subtract: ['$amount', '$filledAmount'] } },
          orderCount: { $sum: 1 },
        },
      },
      {
        $sort: { _id: 1 }, // Lowest sell prices first
      },
      {
        $limit: 20,
      },
    ]);

    res.json({
      buyOrders: buyOrders.map((o) => ({
        price: o._id,
        amount: o.totalAmount,
        orderCount: o.orderCount,
      })),
      sellOrders: sellOrders.map((o) => ({
        price: o._id,
        amount: o.totalAmount,
        orderCount: o.orderCount,
      })),
    });
  } catch (error) {
    console.error('Error fetching order book:', error);
    res.status(500).json({ error: 'Failed to fetch order book' });
  }
});

// Cancel a limit order
router.post('/cancel/:orderId', async (req, res) => {
  try {
    const { orderId } = req.params;
    const { userAddress } = req.body;

    if (!userAddress) {
      return res.status(400).json({ error: 'User address required' });
    }

    const order = await LimitOrder.findOne({ orderId });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Verify ownership
    if (order.userAddress !== userAddress) {
      return res.status(403).json({ error: 'Not authorized to cancel this order' });
    }

    // Can only cancel active or partially filled orders
    if (order.status !== 'active' && order.status !== 'partially_filled') {
      return res.status(400).json({ error: 'Order cannot be cancelled' });
    }

    order.status = 'cancelled';
    order.lastUpdated = Date.now();
    await order.save();

    res.json({
      success: true,
      order,
    });
  } catch (error) {
    console.error('Error cancelling order:', error);
    res.status(500).json({ error: 'Failed to cancel order' });
  }
});

// Get order by ID
router.get('/:orderId', async (req, res) => {
  try {
    const { orderId } = req.params;

    const order = await LimitOrder.findOne({ orderId });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json(order);
  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

// Update order (for partial fills)
router.patch('/:orderId/fill', async (req, res) => {
  try {
    const { orderId } = req.params;
    const { filledAmount } = req.body;

    const order = await LimitOrder.findOne({ orderId });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (filledAmount > order.amount) {
      return res.status(400).json({ error: 'Filled amount cannot exceed order amount' });
    }

    order.filledAmount = filledAmount;

    if (filledAmount >= order.amount) {
      order.status = 'filled';
    } else if (filledAmount > 0) {
      order.status = 'partially_filled';
    }

    order.lastUpdated = Date.now();
    await order.save();

    res.json({
      success: true,
      order,
    });
  } catch (error) {
    console.error('Error updating order:', error);
    res.status(500).json({ error: 'Failed to update order' });
  }
});

// Expire old orders (cleanup endpoint - can be called by a cron job)
router.post('/cleanup/expired', async (req, res) => {
  try {
    const result = await LimitOrder.updateMany(
      {
        status: { $in: ['active', 'partially_filled'] },
        expiresAt: { $lt: Date.now() },
      },
      {
        $set: {
          status: 'expired',
          lastUpdated: Date.now(),
        },
      }
    );

    res.json({
      success: true,
      expiredCount: result.modifiedCount,
    });
  } catch (error) {
    console.error('Error expiring orders:', error);
    res.status(500).json({ error: 'Failed to expire orders' });
  }
});

export default router;
