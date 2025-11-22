import express, { Request, Response } from 'express';
import Comment from '../models/Comment';

const router = express.Router();

// Get all comments for a market
router.get('/:marketId', async (req: Request, res: Response) => {
  try {
    const { marketId } = req.params;
    const comments = await Comment.find({ marketId })
      .sort({ timestamp: 1 }) // Oldest first for chronological display
      .lean();

    res.json(comments);
  } catch (error) {
    console.error('Error fetching comments:', error);
    res.status(500).json({ error: 'Failed to fetch comments' });
  }
});

// Get a single comment by ID
router.get('/comment/:commentId', async (req: Request, res: Response) => {
  try {
    const commentId = parseInt(req.params.commentId);
    const comment = await Comment.findOne({ commentId }).lean();

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    res.json(comment);
  } catch (error) {
    console.error('Error fetching comment:', error);
    res.status(500).json({ error: 'Failed to fetch comment' });
  }
});

// Get top comments by upvotes
router.get('/:marketId/top', async (req: Request, res: Response) => {
  try {
    const { marketId } = req.params;
    const limit = parseInt(req.query.limit as string) || 10;

    const comments = await Comment.find({ marketId })
      .sort({ upvotes: -1, timestamp: 1 })
      .limit(limit)
      .lean();

    res.json(comments);
  } catch (error) {
    console.error('Error fetching top comments:', error);
    res.status(500).json({ error: 'Failed to fetch top comments' });
  }
});

// Get comments by author
router.get('/author/:address', async (req: Request, res: Response) => {
  try {
    const { address } = req.params;
    const comments = await Comment.find({ author: address })
      .sort({ timestamp: -1 })
      .lean();

    res.json(comments);
  } catch (error) {
    console.error('Error fetching author comments:', error);
    res.status(500).json({ error: 'Failed to fetch author comments' });
  }
});

// Get comment statistics for a market
router.get('/:marketId/stats', async (req: Request, res: Response) => {
  try {
    const { marketId } = req.params;

    const totalComments = await Comment.countDocuments({ marketId });
    const encryptedComments = await Comment.countDocuments({
      marketId,
      isEncrypted: true
    });
    const totalUpvotes = await Comment.aggregate([
      { $match: { marketId } },
      { $group: { _id: null, total: { $sum: '$upvotes' } } }
    ]);
    const totalEarnings = await Comment.aggregate([
      { $match: { marketId, isEncrypted: true } },
      { $group: { _id: null, total: { $sum: '$earningsAmount' } } }
    ]);

    res.json({
      totalComments,
      encryptedComments,
      freeComments: totalComments - encryptedComments,
      totalUpvotes: totalUpvotes[0]?.total || 0,
      totalEarnings: totalEarnings[0]?.total || 0,
    });
  } catch (error) {
    console.error('Error fetching comment stats:', error);
    res.status(500).json({ error: 'Failed to fetch comment statistics' });
  }
});

// Check if user has access to encrypted comment
router.get('/access/:commentId/:userAddress', async (req: Request, res: Response) => {
  try {
    const { commentId, userAddress } = req.params;

    // Find comment by ID (works with both string object IDs and numeric IDs)
    const comment = await Comment.findOne({ commentId }).lean();

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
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
    console.error('Error checking access:', error);
    res.status(500).json({ error: 'Failed to check access' });
  }
});

export default router;
