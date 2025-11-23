import express, { Request, Response } from "express";
import { SuiClient } from "@mysten/sui/client";
import Comment from "../models/Comment";
import { handleCommentPostedEvents } from "../services/eventHandlers";

const router = express.Router();

// Get all comments for a market
router.get("/:marketId", async (req: Request, res: Response) => {
  try {
    const { marketId } = req.params;
    const comments = await Comment.find({ marketId })
      .sort({ timestamp: 1 }) // Oldest first for chronological display
      .lean();

    res.json(comments);
  } catch (error) {
    console.error("Error fetching comments:", error);
    res.status(500).json({ error: "Failed to fetch comments" });
  }
});

// Get a single comment by ID
router.get("/comment/:commentId", async (req: Request, res: Response) => {
  try {
    const commentId = parseInt(req.params.commentId);
    const comment = await Comment.findOne({ commentId }).lean();

    if (!comment) {
      return res.status(404).json({ error: "Comment not found" });
    }

    res.json(comment);
  } catch (error) {
    console.error("Error fetching comment:", error);
    res.status(500).json({ error: "Failed to fetch comment" });
  }
});

// Get top comments by upvotes
router.get("/:marketId/top", async (req: Request, res: Response) => {
  try {
    const { marketId } = req.params;
    const limit = parseInt(req.query.limit as string) || 10;

    const comments = await Comment.find({ marketId })
      .sort({ upvotes: -1, timestamp: 1 })
      .limit(limit)
      .lean();

    res.json(comments);
  } catch (error) {
    console.error("Error fetching top comments:", error);
    res.status(500).json({ error: "Failed to fetch top comments" });
  }
});

// Get comments by author
router.get("/author/:address", async (req: Request, res: Response) => {
  try {
    const { address } = req.params;
    const comments = await Comment.find({ author: address })
      .sort({ timestamp: -1 })
      .lean();

    res.json(comments);
  } catch (error) {
    console.error("Error fetching author comments:", error);
    res.status(500).json({ error: "Failed to fetch author comments" });
  }
});

// Get comment statistics for a market
router.get("/:marketId/stats", async (req: Request, res: Response) => {
  try {
    const { marketId } = req.params;

    const totalComments = await Comment.countDocuments({ marketId });
    const encryptedComments = await Comment.countDocuments({
      marketId,
      isEncrypted: true,
    });
    const totalUpvotes = await Comment.aggregate([
      { $match: { marketId } },
      { $group: { _id: null, total: { $sum: "$upvotes" } } },
    ]);
    const totalEarnings = await Comment.aggregate([
      { $match: { marketId, isEncrypted: true } },
      { $group: { _id: null, total: { $sum: "$earningsAmount" } } },
    ]);

    res.json({
      totalComments,
      encryptedComments,
      freeComments: totalComments - encryptedComments,
      totalUpvotes: totalUpvotes[0]?.total || 0,
      totalEarnings: totalEarnings[0]?.total || 0,
    });
  } catch (error) {
    console.error("Error fetching comment stats:", error);
    res.status(500).json({ error: "Failed to fetch comment statistics" });
  }
});

// Check if user has access to encrypted comment
router.get(
  "/access/:commentId/:userAddress",
  async (req: Request, res: Response) => {
    try {
      const { commentId, userAddress } = req.params;

      // Find comment by ID (works with both string object IDs and numeric IDs)
      const comment = await Comment.findOne({ commentId }).lean();

      if (!comment) {
        return res.status(404).json({ error: "Comment not found" });
      }

      // Check access: free comments, author, or purchaser
      const hasAccess =
        !comment.isEncrypted ||
        comment.author === userAddress ||
        comment.purchasers.includes(userAddress);

      res.json({
        hasAccess,
        isEncrypted: comment.isEncrypted,
        unlockPrice: comment.unlockPrice,
        isAuthor: comment.author === userAddress,
      });
    } catch (error) {
      console.error("Error checking access:", error);
      res.status(500).json({ error: "Failed to check access" });
    }
  }
);

// Manually process a transaction to index comment events
// POST /api/comments/process-tx/:txDigest
router.post("/process-tx/:txDigest", async (req: Request, res: Response) => {
  try {
    const { txDigest } = req.params;
    const SUI_RPC_URL =
      process.env.SUI_RPC_URL || "https://fullnode.testnet.sui.io:443";
    const PACKAGE_ID = process.env.PACKAGE_ID || "";
    const client = new SuiClient({ url: SUI_RPC_URL });

    console.log(`🔍 Processing transaction: ${txDigest}`);

    // Get transaction details
    const tx = await client.getTransactionBlock({
      digest: txDigest,
      options: {
        showEvents: true,
        showEffects: true,
      },
    });

    if (!tx.events || tx.events.length === 0) {
      return res.json({
        success: false,
        message: "No events found in transaction",
        events: [],
      });
    }

    console.log(`📋 Found ${tx.events.length} event(s) in transaction`);

    // Filter for CommentPosted events
    const commentEvents = tx.events.filter((event: any) => {
      const eventType = event.type || "";
      return (
        eventType.includes("CommentPosted") ||
        eventType.includes("encrypted_comments::CommentPosted")
      );
    });

    if (commentEvents.length === 0) {
      return res.json({
        success: false,
        message: "No CommentPosted events found in transaction",
        allEvents: tx.events.map((e: any) => ({
          type: e.type,
          parsedJson: e.parsedJson,
        })),
      });
    }

    console.log(`📝 Found ${commentEvents.length} CommentPosted event(s)`);

    // Process the events using the handler
    await handleCommentPostedEvents(commentEvents, client);

    // Check if comments were created
    const processedComments = [];
    for (const event of commentEvents) {
      const parsedEvent = event.parsedJson as any;
      if (parsedEvent?.comment_id) {
        const comment = await Comment.findOne({
          commentId: parsedEvent.comment_id,
        });
        if (comment) {
          processedComments.push({
            commentId: comment.commentId,
            marketId: comment.marketId,
            author: comment.author,
          });
        }
      }
    }

    res.json({
      success: true,
      message: `Processed ${commentEvents.length} CommentPosted event(s)`,
      eventsProcessed: commentEvents.length,
      commentsIndexed: processedComments.length,
      comments: processedComments,
      eventDetails: commentEvents.map((e: any) => ({
        type: e.type,
        parsedJson: e.parsedJson,
      })),
    });
  } catch (error) {
    console.error("Error processing transaction:", error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

// Get purchaser count for a comment
router.get("/purchasers-count/:commentId", async (req: Request, res: Response) => {
  try {
    const commentId = parseInt(req.params.commentId);
    const comment = await Comment.findOne({ commentId }).lean();
    if (!comment) {
      return res.status(404).json({ error: "Comment not found" });
    }
    const count = Array.isArray(comment.purchasers) ? comment.purchasers.length : 0;
    res.json({ commentId, purchasersCount: count });
  } catch (error) {
    console.error("Error fetching purchasers count:", error);
    res.status(500).json({ error: "Failed to fetch purchasers count" });
  }
});

export default router;
