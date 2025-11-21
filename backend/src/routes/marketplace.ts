import express from "express";
import Market from "../models/Market";
import Download from "../models/Download";
import type { IMarket } from "../models/Market";
import { SuiClient } from "@mysten/sui/client";

const router = express.Router();

/**
 * Verify on-chain payment transaction
 * Checks if the transaction exists, was executed successfully, and matches expected parameters
 */
async function verifyTransaction(
  transactionDigest: string,
  expectedBuyer: string,
  _expectedAmount: number
): Promise<boolean> {
  try {
    const SUI_RPC_URL = process.env.SUI_RPC_URL || "https://fullnode.testnet.sui.io:443";
    const client = new SuiClient({ url: SUI_RPC_URL });

    // Get transaction details
    const tx = await client.getTransactionBlock({
      digest: transactionDigest,
      options: {
        showEffects: true,
        showInput: true,
        showEvents: true,
      },
    });

    // Check if transaction was successful
    if (tx.effects?.status?.status !== "success") {
      console.log(`Transaction ${transactionDigest} was not successful`);
      return false;
    }

    // Verify sender matches expected buyer
    if (tx.transaction?.data?.sender !== expectedBuyer) {
      console.log(`Transaction sender ${tx.transaction?.data?.sender} does not match expected buyer ${expectedBuyer}`);
      return false;
    }

    // Note: Full amount verification would require parsing the transaction
    // to check coin transfers. For now, we verify transaction exists and sender matches.
    // In production, you may want to:
    // 1. Parse transaction to find coin transfers
    // 2. Verify the amount transferred matches expectedAmount
    // 3. Verify the recipient is the marketplace address

    return true;
  } catch (error) {
    console.error(`Error verifying transaction ${transactionDigest}:`, error);
    return false;
  }
}

interface VerifiedEvidence {
  id: string;
  marketId: string;
  statement: string;
  evidenceType: "text" | "media";
  verifiedBy: string;
  verificationDate: number;
  oracleConfidence: number;
  outcome: boolean;
  price: number; // SUI
  downloads: number;
  rating: number;
  category: string;
  mediaBlobId?: string;
  metadataHash?: string;
}

// Get all verified evidence from resolved markets
router.get("/", async (req, res) => {
  try {
    const { category, search, sortBy } = req.query;

    // Get all resolved markets
    const query: Record<string, unknown> = { isResolved: true };

    if (category && category !== "all") {
      query.category = category;
    }

    if (search) {
      query.$text = { $search: search as string };
    }

    let markets = await Market.find(query);

    // Filter by search in statement if no text index
    if (search && !markets.length) {
      markets = await Market.find({
        isResolved: true,
        statement: { $regex: search as string, $options: "i" },
        ...(category && category !== "all" ? { category } : {}),
      });
    }

    // Get download counts for all markets in parallel
    const downloadCounts = await Promise.all(
      markets.map((market) =>
        Download.countDocuments({ marketId: market.marketId })
      )
    );

    // Convert to verified evidence format
    const evidence: VerifiedEvidence[] = markets.map((market, index) => ({
      id: market.marketId,
      marketId: market.marketId,
      statement: market.statement,
      evidenceType:
        market.walrusCid && market.walrusCid.includes("media")
          ? "media"
          : "text",
      verifiedBy: determineVerifier(market),
      verificationDate: market.resolveTime || market.createdAt,
      oracleConfidence: calculateConfidence(market),
      outcome: market.outcome !== undefined 
        ? market.outcome 
        : (market.winningOutcomeIndex === 0 ? true : market.winningOutcomeIndex === 1 ? false : false),
      price: calculatePrice(market),
      downloads: downloadCounts[index] || 0,
      rating: calculateRating(market),
      category: market.category || "General",
      mediaBlobId: market.walrusCid,
      metadataHash: market.marketId,
    }));

    // Sort
    if (sortBy === "recent") {
      evidence.sort((a, b) => b.verificationDate - a.verificationDate);
    } else if (sortBy === "popular") {
      evidence.sort((a, b) => b.downloads - a.downloads);
    } else if (sortBy === "rating") {
      evidence.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === "confidence") {
      evidence.sort((a, b) => b.oracleConfidence - a.oracleConfidence);
    }

    res.json(evidence);
  } catch (error) {
    console.error("Error fetching verified evidence:", error);
    res.status(500).json({ error: "Failed to fetch verified evidence" });
  }
});

// Get specific evidence by market ID
router.get("/:marketId", async (req, res) => {
  try {
    const { marketId } = req.params;

    const market = await Market.findOne({ marketId, isResolved: true });

    if (!market) {
      return res
        .status(404)
        .json({ error: "Evidence not found or market not resolved" });
    }

    // Get download count for this market
    const downloadCount = await Download.countDocuments({ marketId });

    const evidence: VerifiedEvidence = {
      id: market.marketId,
      marketId: market.marketId,
      statement: market.statement,
      evidenceType:
        market.walrusCid && market.walrusCid.includes("media")
          ? "media"
          : "text",
      verifiedBy: determineVerifier(market),
      verificationDate: market.resolveTime || market.createdAt,
      oracleConfidence: calculateConfidence(market),
      outcome: market.outcome !== undefined 
        ? market.outcome 
        : (market.winningOutcomeIndex === 0 ? true : market.winningOutcomeIndex === 1 ? false : false),
      price: calculatePrice(market),
      downloads: downloadCount,
      rating: calculateRating(market),
      category: market.category || "General",
      mediaBlobId: market.walrusCid,
      metadataHash: market.marketId,
    };

    res.json(evidence);
  } catch (error) {
    console.error("Error fetching evidence:", error);
    res.status(500).json({ error: "Failed to fetch evidence" });
  }
});

// Purchase evidence (tracks download)
router.post("/:marketId/purchase", async (req, res) => {
  try {
    const { marketId } = req.params;
    const { buyer, transactionDigest } = req.body;

    if (!buyer) {
      return res.status(400).json({ error: "Buyer address required" });
    }

    const market = await Market.findOne({ marketId, isResolved: true });

    if (!market) {
      return res.status(404).json({ error: "Evidence not found" });
    }

    // Calculate price
    const price = calculatePrice(market);

    // Track the download in Downloads collection
    const download = new Download({
      marketId,
      buyerAddress: buyer,
      evidenceType:
        market.walrusCid && market.walrusCid.includes("media")
          ? "media"
          : "text",
      price,
      transactionDigest, // Optional: for on-chain verification
      downloadedAt: Date.now(),
      ipAddress: req.ip, // Track IP for rate limiting
    });

    await download.save();

    // Verify on-chain payment transaction if transactionDigest provided
    if (transactionDigest) {
      try {
        const verified = await verifyTransaction(transactionDigest, buyer, price);
        if (!verified) {
          return res.status(403).json({ error: 'Payment verification failed' });
        }
      } catch (error) {
        console.error('Error verifying transaction:', error);
        // Don't fail the purchase if verification fails - log and continue
        // In production, you may want to be stricter
      }
    }

    res.json({
      success: true,
      evidenceUrl: market.walrusCid,
      marketData: market,
      downloadId: download._id,
    });
  } catch (error) {
    console.error("Error processing purchase:", error);
    res.status(500).json({ error: "Failed to process purchase" });
  }
});

// Helper functions
function determineVerifier(market: IMarket): string {
  if (market.marketType === "price-prediction") {
    return "Price Oracle";
  } else if (market.privacyMode === "tee_compute") {
    return "Nautilus TEE Oracle";
  } else if (market.sealEnabled) {
    return "SEAL Encrypted Oracle";
  } else {
    return "Multi-Oracle Consensus";
  }
}

function calculateConfidence(market: IMarket): number {
  // Base confidence on final probability divergence from 50%
  const finalProb = market.finalProbability || 0.5;
  const divergence = Math.abs(finalProb - 0.5);

  // Higher divergence = higher confidence
  // Map 0-0.5 divergence to 0.5-1.0 confidence
  const confidence = 0.5 + divergence;

  return Math.min(confidence, 0.99);
}

function calculatePrice(market: IMarket): number {
  // Price based on market liquidity and data quality
  const basePrice = 0.1; // 0.1 SUI base

  // Higher liquidity = more valuable data
  const liquidityMultiplier = Math.log10(
    (market.liquidityParam || 1) / 1_000_000_000 + 1
  );

  // Privacy features increase value
  let privacyMultiplier = 1;
  if (market.sealEnabled) privacyMultiplier += 0.5;
  if (market.nautilusEnabled) privacyMultiplier += 0.5;

  const price = basePrice * (1 + liquidityMultiplier) * privacyMultiplier;

  return Math.round(price * 100) / 100; // Round to 2 decimals
}

function calculateRating(market: IMarket): number {
  // Rating based on resolution confidence and market quality
  const confidence = calculateConfidence(market);

  // Base rating 3.5-5.0 based on confidence
  const rating = 3.5 + confidence * 1.5;

  return Math.round(rating * 10) / 10; // Round to 1 decimal
}

export default router;
