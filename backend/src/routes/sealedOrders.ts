import express from 'express';
import { SealedOrder } from '../models/SealedOrder';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Create a new sealed order
router.post('/create', async (req, res) => {
  try {
    const {
      marketId,
      userAddress,
      encryptedData,
      encryptionKey,
      metadata,
      revealTime,
      expiresIn,
    } = req.body;

    // Validate required fields
    if (!marketId || !userAddress || !encryptedData || !encryptionKey || !metadata) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Calculate expiration time
    const expiresAt = new Date(Date.now() + expiresIn * 60 * 60 * 1000);

    // Create sealed order
    const sealedOrder = new SealedOrder({
      orderId: uuidv4(),
      marketId,
      userAddress,
      encryptedData,
      encryptionKey,
      metadata,
      revealTime: revealTime || 'resolution',
      status: 'active',
      expiresAt,
    });

    await sealedOrder.save();

    res.json({
      success: true,
      orderId: sealedOrder.orderId,
      message: 'Sealed order created successfully',
    });
  } catch (error) {
    console.error('Error creating sealed order:', error);
    res.status(500).json({ error: 'Failed to create sealed order' });
  }
});

// Get sealed orders by market (only shows encrypted data)
router.get('/market/:marketId', async (req, res) => {
  try {
    const { marketId } = req.params;
    const { status } = req.query;

    const query: any = { marketId };
    if (status) {
      query.status = status;
    }

    const orders = await SealedOrder.find(query)
      .select('-encryptedData -encryptionKey') // Don't send encrypted data by default
      .sort({ createdAt: -1 })
      .limit(100);

    // Return summary statistics
    const activeCount = await SealedOrder.countDocuments({
      marketId,
      status: 'active',
    });
    const matchedCount = await SealedOrder.countDocuments({
      marketId,
      status: 'matched',
    });

    res.json({
      orders: orders.map(order => ({
        orderId: order.orderId,
        marketId: order.marketId,
        userAddress: order.userAddress.slice(0, 8) + '...', // Anonymize
        status: order.status,
        revealTime: order.revealTime,
        createdAt: order.createdAt,
        expiresAt: order.expiresAt,
        revealedData: order.status === 'revealed' ? order.revealedData : null,
      })),
      stats: {
        active: activeCount,
        matched: matchedCount,
      },
    });
  } catch (error) {
    console.error('Error fetching sealed orders:', error);
    res.status(500).json({ error: 'Failed to fetch sealed orders' });
  }
});

// Get sealed orders by user
router.get('/user/:userAddress', async (req, res) => {
  try {
    const { userAddress } = req.params;
    const { status } = req.query;

    const query: any = { userAddress };
    if (status) {
      query.status = status;
    }

    const orders = await SealedOrder.find(query)
      .select('-encryptedData -encryptionKey') // Don't send encrypted data
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      orders: orders.map(order => ({
        orderId: order.orderId,
        marketId: order.marketId,
        status: order.status,
        revealTime: order.revealTime,
        createdAt: order.createdAt,
        expiresAt: order.expiresAt,
        matchedAt: order.matchedAt,
        revealedAt: order.revealedAt,
        revealedData: order.status === 'revealed' ? order.revealedData : null,
      })),
    });
  } catch (error) {
    console.error('Error fetching user sealed orders:', error);
    res.status(500).json({ error: 'Failed to fetch sealed orders' });
  }
});

// Cancel a sealed order
router.post('/cancel/:orderId', async (req, res) => {
  try {
    const { orderId } = req.params;
    const { userAddress } = req.body;

    const order = await SealedOrder.findOne({ orderId, userAddress });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status !== 'active') {
      return res.status(400).json({ error: 'Order cannot be cancelled' });
    }

    order.status = 'cancelled';
    await order.save();

    res.json({ success: true, message: 'Order cancelled successfully' });
  } catch (error) {
    console.error('Error cancelling sealed order:', error);
    res.status(500).json({ error: 'Failed to cancel order' });
  }
});

// Oracle endpoint: Get encrypted order data for matching
router.post('/oracle/decrypt', async (req, res) => {
  try {
    const { orderId, oracleAddress } = req.body;

    const order = await SealedOrder.findOne({ orderId });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Verify oracle address matches
    if (order.metadata.encryptedFor !== oracleAddress) {
      return res.status(403).json({ error: 'Unauthorized oracle address' });
    }

    // Return encrypted data for oracle to decrypt
    res.json({
      orderId: order.orderId,
      encryptedData: order.encryptedData,
      encryptionKey: order.encryptionKey,
      metadata: order.metadata,
    });
  } catch (error) {
    console.error('Error retrieving encrypted order:', error);
    res.status(500).json({ error: 'Failed to retrieve order' });
  }
});

// Oracle endpoint: Reveal order after matching
router.post('/oracle/reveal', async (req, res) => {
  try {
    const { orderId, oracleAddress, revealedData } = req.body;

    const order = await SealedOrder.findOne({ orderId });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Verify oracle address
    if (order.metadata.encryptedFor !== oracleAddress) {
      return res.status(403).json({ error: 'Unauthorized oracle address' });
    }

    // Update order with revealed data
    if (order.revealTime !== 'never') {
      order.revealedData = revealedData;
      order.revealedAt = new Date();
      order.status = 'revealed';
    } else {
      order.status = 'matched';
    }

    order.matchedAt = new Date();
    await order.save();

    res.json({ success: true, message: 'Order updated successfully' });
  } catch (error) {
    console.error('Error revealing order:', error);
    res.status(500).json({ error: 'Failed to reveal order' });
  }
});

// Cleanup expired orders (called by cron job or manually)
router.post('/cleanup-expired', async (req, res) => {
  try {
    const result = await SealedOrder.updateMany(
      {
        status: 'active',
        expiresAt: { $lt: new Date() },
      },
      {
        $set: { status: 'expired' },
      }
    );

    res.json({
      success: true,
      expired: result.modifiedCount,
    });
  } catch (error) {
    console.error('Error cleaning up expired orders:', error);
    res.status(500).json({ error: 'Failed to cleanup expired orders' });
  }
});

export default router;
