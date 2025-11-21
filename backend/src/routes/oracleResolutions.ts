import express from 'express';
import { OracleResolution } from '../models/OracleResolution';
import { Oracle } from '../models/Oracle';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Create resolution request
router.post('/create', async (req, res) => {
  try {
    const {
      marketId,
      marketStatement,
      requestedBy,
      votingWindow, // In hours
      requiredVotes,
      requiredConsensus,
      metadata,
    } = req.body;

    if (!marketId || !marketStatement || !requestedBy) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const votingDeadline = new Date();
    votingDeadline.setHours(votingDeadline.getHours() + (votingWindow || 24));

    const resolution = new OracleResolution({
      resolutionId: uuidv4(),
      marketId,
      marketStatement,
      requestedBy,
      requestedAt: new Date(),
      votingDeadline,
      status: 'voting',
      requiredVotes: requiredVotes || 3,
      requiredConsensus: requiredConsensus || 75,
      opinions: [],
      metadata: metadata || {},
    });

    await resolution.save();

    res.json({
      success: true,
      resolutionId: resolution.resolutionId,
      votingDeadline: resolution.votingDeadline,
    });
  } catch (error) {
    console.error('Error creating resolution request:', error);
    res.status(500).json({ error: 'Failed to create resolution request' });
  }
});

// Get pending resolutions for oracle
router.get('/pending/:oracleAddress', async (req, res) => {
  try {
    const { oracleAddress } = req.params;

    // Find resolutions that are in voting status and deadline hasn't passed
    const resolutions = await OracleResolution.find({
      status: 'voting',
      votingDeadline: { $gt: new Date() },
    }).sort({ requestedAt: 1 });

    // Filter out resolutions where this oracle has already voted
    const pending = resolutions.filter(
      (r) => !r.opinions.some((o) => o.oracleAddress === oracleAddress)
    );

    res.json({
      resolutions: pending.map((r) => ({
        resolutionId: r.resolutionId,
        marketId: r.marketId,
        marketStatement: r.marketStatement,
        requestedAt: r.requestedAt,
        votingDeadline: r.votingDeadline,
        currentVotes: r.opinions.length,
        requiredVotes: r.requiredVotes,
        metadata: r.metadata,
      })),
      count: pending.length,
    });
  } catch (error) {
    console.error('Error fetching pending resolutions:', error);
    res.status(500).json({ error: 'Failed to fetch pending resolutions' });
  }
});

// Submit oracle opinion
router.post('/:resolutionId/submit-opinion', async (req, res) => {
  try {
    const { resolutionId } = req.params;
    const { oracleAddress, vote, confidence, reasoning, evidence } = req.body;

    if (!oracleAddress || vote === undefined || !confidence || !reasoning) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const resolution = await OracleResolution.findOne({ resolutionId });

    if (!resolution) {
      return res.status(404).json({ error: 'Resolution not found' });
    }

    if (resolution.status !== 'voting') {
      return res.status(400).json({ error: 'Resolution is not in voting status' });
    }

    if (new Date() > resolution.votingDeadline) {
      return res.status(400).json({ error: 'Voting deadline has passed' });
    }

    // Check if oracle already voted
    if (resolution.opinions.some((o) => o.oracleAddress === oracleAddress)) {
      return res.status(400).json({ error: 'Oracle has already submitted opinion' });
    }

    // Verify oracle exists and is active
    const oracle = await Oracle.findOne({ address: oracleAddress, isActive: true });

    if (!oracle) {
      return res.status(403).json({ error: 'Oracle not found or inactive' });
    }

    // Calculate response time
    const responseTime = Math.floor(
      (Date.now() - resolution.requestedAt.getTime()) / 1000
    );

    // Add opinion
    resolution.opinions.push({
      oracleId: oracle.oracleId,
      oracleAddress,
      oracleName: oracle.name,
      vote,
      confidence,
      reasoning,
      evidence: evidence || '',
      submittedAt: new Date(),
      responseTime,
    });

    // Check if we have enough votes to resolve
    if (resolution.opinions.length >= resolution.requiredVotes) {
      const votesYes = resolution.opinions.filter((o) => o.vote === true).length;
      const votesNo = resolution.opinions.filter((o) => o.vote === false).length;
      const votesUndecided = resolution.opinions.filter((o) => o.vote === null).length;

      const totalDecidedVotes = votesYes + votesNo;
      let consensusReached = false;
      let outcome = false;

      if (totalDecidedVotes > 0) {
        const yesPercentage = (votesYes / totalDecidedVotes) * 100;
        const noPercentage = (votesNo / totalDecidedVotes) * 100;

        if (yesPercentage >= resolution.requiredConsensus) {
          consensusReached = true;
          outcome = true;
        } else if (noPercentage >= resolution.requiredConsensus) {
          consensusReached = true;
          outcome = false;
        }
      }

      if (consensusReached) {
        resolution.status = 'resolved';
        resolution.finalResolution = {
          outcome,
          consensusReached,
          votesYes,
          votesNo,
          votesUndecided,
          consensusPercentage:
            outcome ? (votesYes / totalDecidedVotes) * 100 : (votesNo / totalDecidedVotes) * 100,
          resolvedAt: new Date(),
          executedOnChain: false,
        };
      }
    }

    await resolution.save();

    res.json({
      success: true,
      message: 'Opinion submitted successfully',
      currentStatus: resolution.status,
      totalOpinions: resolution.opinions.length,
      requiredVotes: resolution.requiredVotes,
    });
  } catch (error) {
    console.error('Error submitting oracle opinion:', error);
    res.status(500).json({ error: 'Failed to submit oracle opinion' });
  }
});

// Get resolution details
router.get('/:resolutionId', async (req, res) => {
  try {
    const { resolutionId } = req.params;

    const resolution = await OracleResolution.findOne({ resolutionId });

    if (!resolution) {
      return res.status(404).json({ error: 'Resolution not found' });
    }

    res.json({ resolution });
  } catch (error) {
    console.error('Error fetching resolution:', error);
    res.status(500).json({ error: 'Failed to fetch resolution' });
  }
});

// Get resolutions by market
router.get('/market/:marketId', async (req, res) => {
  try {
    const { marketId } = req.params;

    const resolutions = await OracleResolution.find({ marketId }).sort({ requestedAt: -1 });

    res.json({ resolutions, count: resolutions.length });
  } catch (error) {
    console.error('Error fetching market resolutions:', error);
    res.status(500).json({ error: 'Failed to fetch market resolutions' });
  }
});

// Get all resolutions (with filters)
router.get('/', async (req, res) => {
  try {
    const { status, limit = 50 } = req.query;

    const query: Record<string, unknown> = {};
    if (status) query.status = status;

    const resolutions = await OracleResolution.find(query)
      .sort({ requestedAt: -1 })
      .limit(Number(limit));

    res.json({
      resolutions: resolutions.map((r) => ({
        resolutionId: r.resolutionId,
        marketId: r.marketId,
        marketStatement: r.marketStatement,
        status: r.status,
        requestedAt: r.requestedAt,
        votingDeadline: r.votingDeadline,
        opinions: r.opinions.length,
        requiredVotes: r.requiredVotes,
        finalResolution: r.finalResolution,
      })),
      count: resolutions.length,
    });
  } catch (error) {
    console.error('Error fetching resolutions:', error);
    res.status(500).json({ error: 'Failed to fetch resolutions' });
  }
});

// Mark resolution as executed on-chain
router.post('/:resolutionId/mark-executed', async (req, res) => {
  try {
    const { resolutionId } = req.params;
    const { transactionDigest } = req.body;

    const resolution = await OracleResolution.findOne({ resolutionId });

    if (!resolution) {
      return res.status(404).json({ error: 'Resolution not found' });
    }

    if (resolution.status !== 'resolved') {
      return res.status(400).json({ error: 'Resolution must be resolved first' });
    }

    if (resolution.finalResolution) {
      resolution.finalResolution.executedOnChain = true;
      resolution.finalResolution.transactionDigest = transactionDigest;
    }

    await resolution.save();

    res.json({ success: true, message: 'Resolution marked as executed' });
  } catch (error) {
    console.error('Error marking resolution as executed:', error);
    res.status(500).json({ error: 'Failed to mark resolution as executed' });
  }
});

// Check expired resolutions
router.post('/check-expired', async (req, res) => {
  try {
    const expired = await OracleResolution.find({
      status: 'voting',
      votingDeadline: { $lt: new Date() },
    });

    for (const resolution of expired) {
      if (resolution.opinions.length >= resolution.requiredVotes) {
        // Try to resolve with current votes
        const votesYes = resolution.opinions.filter((o) => o.vote === true).length;
        const votesNo = resolution.opinions.filter((o) => o.vote === false).length;
        const totalDecidedVotes = votesYes + votesNo;

        if (totalDecidedVotes > 0) {
          const outcome = votesYes > votesNo;
          resolution.status = 'resolved';
          resolution.finalResolution = {
            outcome,
            consensusReached: false,
            votesYes,
            votesNo,
            votesUndecided: resolution.opinions.length - totalDecidedVotes,
            consensusPercentage: (Math.max(votesYes, votesNo) / totalDecidedVotes) * 100,
            resolvedAt: new Date(),
            executedOnChain: false,
          };
        } else {
          resolution.status = 'disputed';
        }
      } else {
        resolution.status = 'cancelled';
      }

      await resolution.save();
    }

    res.json({
      success: true,
      processed: expired.length,
    });
  } catch (error) {
    console.error('Error checking expired resolutions:', error);
    res.status(500).json({ error: 'Failed to check expired resolutions' });
  }
});

export default router;
