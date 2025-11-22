import express from "express";
import mongoose from "mongoose";
import { Resolution } from "../models/Resolution";
import Market from "../models/Market";
import Trade from "../models/Trade";
import type { ITrade } from "../models/Trade";

const router = express.Router();

// Submit resolution proposal with evidence - Commented out for now
// router.post('/propose', async (req, res) => {
//   try {
//     const {
//       marketId,
//       proposedBy,
//       proposedOutcome,
//       evidence,
//     } = req.body;

//     if (!marketId || !proposedBy || proposedOutcome === undefined || !evidence) {
//       return res.status(400).json({ error: 'Missing required fields' });
//     }

//     // Check if market exists
//     const market = await Market.findOne({ marketId });
//     if (!market) {
//       return res.status(404).json({ error: 'Market not found' });
//     }

//     // Check if market is ready for resolution
//     const now = new Date();
//     const resolveTime = new Date(market.resolveTime);
//     if (now < resolveTime) {
//       return res.status(400).json({ error: 'Market not yet ready for resolution' });
//     }

//     // Check if already resolved
//     if (market.isResolved) {
//       return res.status(400).json({ error: 'Market already resolved' });
//     }

//     // Create resolution proposal
//     const resolution = new Resolution({
//       marketId,
//       proposedBy,
//       proposedOutcome,
//       evidence: {
//         title: evidence.title,
//         description: evidence.description,
//         sourceUrls: evidence.sourceUrls || [],
//         submittedAt: new Date(),
//       },
//       votes: {
//         yes: 0,
//         no: 0,
//         voters: [],
//       },
//       status: 'pending',
//     });

//     await resolution.save();

//     res.json({
//       message: 'Resolution proposal submitted successfully',
//       resolution,
//     });
//   } catch (error) {
//     console.error('Error submitting resolution:', error);
//     res.status(500).json({ error: 'Failed to submit resolution' });
//   }
// });

// Vote on a resolution proposal
router.post("/vote", async (req, res) => {
  try {
    const { resolutionId, voterAddress, vote } = req.body;

    if (!resolutionId || !voterAddress || !vote) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    if (vote !== "yes" && vote !== "no") {
      return res.status(400).json({ error: "Invalid vote" });
    }

    const resolution = await Resolution.findById(resolutionId);
    if (!resolution) {
      return res.status(404).json({ error: "Resolution not found" });
    }

    if (resolution.status !== "pending") {
      return res
        .status(400)
        .json({ error: "Voting is closed for this resolution" });
    }

    // Check if user already voted
    const existingVote = resolution.votes.voters.find(
      (v) => v.address === voterAddress
    );

    if (existingVote) {
      return res
        .status(400)
        .json({ error: "You have already voted on this resolution" });
    }

    // Calculate voting weight based on user's stake in the market
    const userTrades = await Trade.find({
      marketId: resolution.marketId,
      trader: voterAddress,
    });

    const totalStaked = userTrades.reduce(
      (sum: number, trade: ITrade) => sum + trade.cost,
      0
    );
    const weight = Math.max(1, totalStaked / 1_000_000_000); // 1 SUI = 1 vote weight

    // Add vote
    resolution.votes.voters.push({
      address: voterAddress,
      vote,
      weight,
      timestamp: new Date(),
    });

    // Update vote counts
    if (vote === "yes") {
      resolution.votes.yes += weight;
    } else {
      resolution.votes.no += weight;
    }

    await resolution.save();

    // Check if voting threshold reached (simple majority)
    const totalVotes = resolution.votes.yes + resolution.votes.no;
    const yesPercentage = (resolution.votes.yes / totalVotes) * 100;

    // Auto-approve if >60% yes votes and >10 voters
    if (resolution.votes.voters.length >= 10 && yesPercentage >= 60) {
      resolution.status = "approved";
      resolution.resolvedAt = new Date();
      await resolution.save();

      // Update market
      await Market.findOneAndUpdate(
        { marketId: resolution.marketId },
        {
          $set: {
            isResolved: true,
            outcome: resolution.proposedOutcome,
          },
        }
      );
    }
    // Auto-reject if >60% no votes and >10 voters
    else if (resolution.votes.voters.length >= 10 && yesPercentage <= 40) {
      resolution.status = "rejected";
      await resolution.save();
    }

    res.json({
      message: "Vote recorded successfully",
      resolution,
    });
  } catch (error) {
    console.error("Error recording vote:", error);
    res.status(500).json({ error: "Failed to record vote" });
  }
});

// Get resolution proposals for a market
router.get("/market/:marketId", async (req, res) => {
  try {
    const { marketId } = req.params;
    const { status } = req.query;

    const query: Record<string, unknown> = { marketId };
    if (status) {
      query.status = status;
    }

    const resolutions = await Resolution.find(query)
      .sort({ createdAt: -1 })
      .lean();

    res.json({ resolutions });
  } catch (error) {
    console.error("Error fetching resolutions:", error);
    res.status(500).json({ error: "Failed to fetch resolutions" });
  }
});

// Get specific resolution
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    let resolution;

    // If id starts with "0x", it's a hex string (likely a marketId), not an ObjectId
    // ObjectIds are 24 hex characters without "0x" prefix
    if (id.startsWith("0x") || id.length !== 24) {
      // Search by marketId for hex strings or non-ObjectId formats
      resolution = await Resolution.findOne({ marketId: id }).lean();
    } else {
      // Try ObjectId first (24 hex characters, no "0x" prefix)
      const isValidObjectId = mongoose.Types.ObjectId.isValid(id);
      if (isValidObjectId) {
        try {
          resolution = await Resolution.findById(id).lean();
        } catch (castError) {
          // If casting fails, fall back to marketId search
          resolution = await Resolution.findOne({ marketId: id }).lean();
        }
      } else {
        // Not a valid ObjectId, try marketId
        resolution = await Resolution.findOne({ marketId: id }).lean();
      }
    }

    if (!resolution) {
      return res.status(404).json({ error: "Resolution not found" });
    }

    res.json({ resolution });
  } catch (error) {
    console.error("Error fetching resolution:", error);
    res.status(500).json({ error: "Failed to fetch resolution" });
  }
});

// Get all pending resolutions (for governance dashboard)
router.get("/pending/all", async (req, res) => {
  try {
    const { limit = 50, skip = 0 } = req.query;

    const resolutions = await Resolution.find({ status: "pending" })
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip(Number(skip))
      .lean();

    const total = await Resolution.countDocuments({ status: "pending" });

    // Enrich with market data
    const enrichedResolutions = await Promise.all(
      resolutions.map(async (res) => {
        const market = await Market.findOne({ marketId: res.marketId }).lean();
        return {
          ...res,
          marketStatement: market?.statement,
        };
      })
    );

    res.json({
      resolutions: enrichedResolutions,
      total,
      hasMore: total > Number(skip) + resolutions.length,
    });
  } catch (error) {
    console.error("Error fetching pending resolutions:", error);
    res.status(500).json({ error: "Failed to fetch pending resolutions" });
  }
});

// Dispute a resolution (create counter-proposal)
router.post("/dispute/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { disputedBy, evidence } = req.body;

    const resolution = await Resolution.findById(id);

    if (!resolution) {
      return res.status(404).json({ error: "Resolution not found" });
    }

    if (resolution.status !== "approved") {
      return res
        .status(400)
        .json({ error: "Can only dispute approved resolutions" });
    }

    // Mark as disputed
    resolution.status = "disputed";
    await resolution.save();

    // Create counter-proposal
    const counterProposal = new Resolution({
      marketId: resolution.marketId,
      proposedBy: disputedBy,
      proposedOutcome: !resolution.proposedOutcome, // Opposite outcome
      evidence: {
        title: evidence.title,
        description: evidence.description,
        sourceUrls: evidence.sourceUrls || [],
        submittedAt: new Date(),
      },
      votes: {
        yes: 0,
        no: 0,
        voters: [],
      },
      status: "pending",
    });

    await counterProposal.save();

    res.json({
      message: "Dispute created successfully",
      originalResolution: resolution,
      counterProposal,
    });
  } catch (error) {
    console.error("Error creating dispute:", error);
    res.status(500).json({ error: "Failed to create dispute" });
  }
});

export default router;
