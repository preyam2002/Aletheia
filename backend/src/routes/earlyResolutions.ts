import express from 'express';
import { EarlyResolution } from '../models/EarlyResolution';
import { EarlyResolutionVote } from '../models/EarlyResolutionVote';
import { Oracle } from '../models/Oracle';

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

// Submit oracle vote on early resolution
router.post('/:id/vote', async (req, res) => {
  try {
    const { id } = req.params;
    const { oracleId, oracleAddress, oracleName, vote, confidence, reasoning } = req.body;

    if (!oracleId || !oracleAddress || !oracleName || !vote || confidence === undefined || !reasoning) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const earlyResolution = await EarlyResolution.findById(id);

    if (!earlyResolution) {
      return res.status(404).json({ error: 'Early resolution not found' });
    }

    if (earlyResolution.status !== 'voting') {
      return res.status(400).json({ error: 'Early resolution is not in voting state' });
    }

    // Check if voting deadline has passed
    if (earlyResolution.votingDeadline && new Date() > earlyResolution.votingDeadline) {
      return res.status(400).json({ error: 'Voting deadline has passed' });
    }

    // Verify oracle exists and is active
    const oracle = await Oracle.findOne({ oracleId, isActive: true });
    if (!oracle) {
      return res.status(403).json({ error: 'Oracle not found or inactive' });
    }

    // Check if oracle already voted
    const existingVote = await EarlyResolutionVote.findOne({
      earlyResolutionId: id,
      oracleId,
    });

    if (existingVote) {
      return res.status(400).json({ error: 'Oracle has already voted on this request' });
    }

    // Create vote
    const voteRecord = new EarlyResolutionVote({
      earlyResolutionId: id,
      marketId: earlyResolution.marketId,
      oracleId,
      oracleAddress,
      oracleName,
      vote,
      confidence,
      reasoning,
    });

    await voteRecord.save();

    // Update vote counts
    if (vote === 'approve') {
      earlyResolution.approveVotes += 1;
    } else if (vote === 'reject') {
      earlyResolution.rejectVotes += 1;
    } else if (vote === 'abstain') {
      earlyResolution.abstainVotes += 1;
    }

    // Check if consensus is reached
    const totalVotes = earlyResolution.approveVotes + earlyResolution.rejectVotes + earlyResolution.abstainVotes;

    if (totalVotes >= earlyResolution.requiredVotes) {
      // Calculate consensus (excluding abstains)
      const decidingVotes = earlyResolution.approveVotes + earlyResolution.rejectVotes;
      const consensusPercentage = decidingVotes > 0
        ? (earlyResolution.approveVotes / decidingVotes) * 100
        : 0;

      if (consensusPercentage >= earlyResolution.requiredConsensus) {
        earlyResolution.status = 'approved';
        earlyResolution.resolvedAt = new Date();
      } else if ((earlyResolution.rejectVotes / decidingVotes) * 100 >= earlyResolution.requiredConsensus) {
        earlyResolution.status = 'rejected';
        earlyResolution.resolvedAt = new Date();
      }
    }

    await earlyResolution.save();

    res.json({
      success: true,
      vote: voteRecord,
      earlyResolution: {
        id: earlyResolution._id,
        status: earlyResolution.status,
        approveVotes: earlyResolution.approveVotes,
        rejectVotes: earlyResolution.rejectVotes,
        abstainVotes: earlyResolution.abstainVotes,
      },
    });
  } catch (error) {
    console.error('Error submitting early resolution vote:', error);
    res.status(500).json({ error: 'Failed to submit vote' });
  }
});

// Get votes for an early resolution
router.get('/:id/votes', async (req, res) => {
  try {
    const { id } = req.params;

    const votes = await EarlyResolutionVote.find({ earlyResolutionId: id })
      .sort({ submittedAt: 1 });

    res.json({ votes });
  } catch (error) {
    console.error('Error fetching early resolution votes:', error);
    res.status(500).json({ error: 'Failed to fetch votes' });
  }
});

// Get pending votes for an oracle
router.get('/pending/oracle/:oracleId', async (req, res) => {
  try {
    const { oracleId } = req.params;

    // Use aggregation pipeline to get voting resolutions and filter by oracle votes in a single query
    const pendingVotes = await EarlyResolution.aggregate([
      // Match voting resolutions
      { $match: { status: 'voting' } },
      // Left join with votes to find if this oracle voted
      {
        $lookup: {
          from: 'earlyresolutionvotes',
          let: { resolutionId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$earlyResolutionId', '$$resolutionId'] },
                    { $eq: ['$oracleId', oracleId] },
                  ],
                },
              },
            },
          ],
          as: 'oracleVote',
        },
      },
      // Filter out resolutions where oracle already voted
      { $match: { oracleVote: { $size: 0 } } },
      // Remove the oracleVote field from output
      { $project: { oracleVote: 0 } },
      // Sort by creation date
      { $sort: { createdAt: -1 } },
    ]);

    res.json({ pendingVotes });
  } catch (error) {
    console.error('Error fetching pending votes for oracle:', error);
    res.status(500).json({ error: 'Failed to fetch pending votes' });
  }
});

export default router;
