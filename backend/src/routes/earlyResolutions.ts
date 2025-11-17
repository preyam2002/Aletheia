import express from 'express';
import { EarlyResolution } from '../models/EarlyResolution';

const router = express.Router();

// Get early resolution by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const earlyResolution = await EarlyResolution.findById(id);

    if (!earlyResolution) {
      return res.status(404).json({ error: 'Early resolution not found' });
    }

    res.json({ earlyResolution });
  } catch (error) {
    console.error('Error fetching early resolution:', error);
    res.status(500).json({ error: 'Failed to fetch early resolution' });
  }
});

// Update early resolution status (for oracle)
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, refundTxDigest, reviewedBy, reviewNotes, resolvedAt } = req.body;

    const earlyResolution = await EarlyResolution.findById(id);

    if (!earlyResolution) {
      return res.status(404).json({ error: 'Early resolution not found' });
    }

    // Update fields
    if (status) earlyResolution.status = status;
    if (refundTxDigest) earlyResolution.refundTxDigest = refundTxDigest;
    if (reviewedBy) earlyResolution.reviewedBy = reviewedBy;
    if (reviewNotes) earlyResolution.reviewNotes = reviewNotes;
    if (resolvedAt) earlyResolution.resolvedAt = new Date(resolvedAt);

    await earlyResolution.save();

    res.json({
      success: true,
      earlyResolution,
    });
  } catch (error) {
    console.error('Error updating early resolution:', error);
    res.status(500).json({ error: 'Failed to update early resolution' });
  }
});

// Get user's early resolution requests
router.get('/user/:address', async (req, res) => {
  try {
    const { address } = req.params;

    const requests = await EarlyResolution.find({ requester: address })
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({ requests });
  } catch (error) {
    console.error('Error fetching user early resolution requests:', error);
    res.status(500).json({ error: 'Failed to fetch user early resolution requests' });
  }
});

export default router;
