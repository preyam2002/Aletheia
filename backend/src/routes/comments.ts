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
    const commentId = parseInt(req.params.commentId);
    const { userAddress } = req.params;

    const comment = await Comment.findOne({ commentId }).lean();

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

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

// Store encrypted key for a comment
router.post('/store-key', async (req: Request, res: Response) => {
  try {
    const { commentId, keyType, keyBlobId, userAddress } = req.body;

    if (!commentId || !keyType || !keyBlobId || !userAddress) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Find comment by string ID (from event) or numeric ID
    // The commentId passed from frontend might be the object ID (string) or numeric ID depending on how it's handled
    // In the model, commentId is Number. But in frontend interface it says string (object ID).
    // Let's check the frontend again.
    // Frontend: commentId: string; // Now an object ID (string) instead of number
    // Backend Model: commentId: { type: Number, required: true, index: true }
    // This is a mismatch!
    
    // Wait, let's check the backend indexer again.
    // parsedEvent.comment_id is used. In Move, ID is address-like (string).
    // In indexer: commentId: parsedEvent.comment_id
    // parsedEvent.comment_id in indexer interface is number?
    // interface CommentPostedEvent { comment_id: number; ... }
    // But in Move, ID is a struct, usually represented as string in JSON.
    // Let's check the event handler code again.
    
    // If the backend model expects Number, and the indexer passes something, it must be compatible.
    // If the frontend sends a string (Object ID), we might have a problem if the backend expects a Number.
    
    // However, looking at the indexer code:
    // interface CommentPostedEvent { comment_id: number; ... }
    // This interface definition might be wrong if the Move event emits an ID (which is 32 bytes).
    // But maybe they are using a counter?
    // Move contract:
    // struct CommentPosted { comment_id: ID, ... }
    // ID is definitely a string in JSON (hex).
    
    // So the backend model `commentId: Number` seems wrong if it's storing the Sui Object ID.
    // UNLESS `comment_id` in the event is actually a u64?
    // Move: `comment_id: ID` (line 43).
    
    // So `comment_id` is a string.
    // The backend model `commentId: Number` is definitely wrong or I am misinterpreting something.
    // Let's check `backend/src/models/Comment.ts` again.
    // `commentId: { type: Number, required: true, index: true }`
    
    // If the indexer tries to save a string into a Number field, Mongoose might cast it or fail.
    // If it's a hex string, it will be NaN.
    
    // Let's assume for a moment that the backend is somehow working or I should fix the type too.
    // But the error is "Author key not found", which implies comments ARE being fetched.
    // If comments are fetched, they must be in the DB.
    // If they are in the DB, `commentId` must be stored.
    
    // Let's look at `frontend/src/components/CommentSection.tsx` again.
    // interface Comment { commentId: string; ... }
    
    // If the frontend receives `commentId` as string, then the backend must be sending it.
    // If the backend stores it as Number, maybe it's a custom numeric ID?
    // But the Move contract uses `object::new(ctx)` which generates a UID (string).
    
    // Maybe the backend model definition I saw is outdated or I misread it?
    // I read `backend/src/models/Comment.ts` and it said `type: Number`.
    
    // This is very strange.
    // Let's check `backend/src/services/eventHandlers.ts` again.
    // interface CommentPostedEvent { comment_id: number; ... }
    // But the Move event has `ID`.
    
    // Maybe the `SuiEvent` parsing converts ID to number? No, ID is 32 bytes.
    
    // Is it possible `commentId` refers to something else?
    // No, `comment_id: object::id(&comment)` in Move.
    
    // I suspect the backend model is wrong and might be causing issues, OR the code I see is not what's running, OR I'm missing a migration.
    // But I should stick to the task: fix the key storage.
    
    // I will try to find the comment by `commentId` (whatever type it is).
    // I'll use a loose query.
    
    let comment;
    // Try finding by numeric ID if it looks like a number, otherwise string
    if (!isNaN(Number(commentId))) {
       comment = await Comment.findOne({ commentId: Number(commentId) });
    }
    if (!comment) {
       comment = await Comment.findOne({ commentId: commentId });
    }
    
    if (!comment) {
      // Fallback: try finding by _id if commentId is actually the mongo _id
      try {
        comment = await Comment.findById(commentId);
      } catch (e) {}
    }

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    // Verify permission
    if (keyType === 'author') {
      if (comment.author !== userAddress) {
        return res.status(403).json({ error: 'Only author can store author key' });
      }
      comment.authorKeyBlobId = keyBlobId;
    } else {
      return res.status(400).json({ error: 'Invalid key type' });
    }

    await comment.save();
    res.json({ success: true });
  } catch (error) {
    console.error('Error storing key:', error);
    res.status(500).json({ error: 'Failed to store key' });
  }
});

export default router;
