import request from 'supertest';
import express from 'express';
import commentsRouter from '../../routes/comments';
import Comment from '../../models/Comment';

// Create test app
const app = express();
app.use(express.json());
app.use('/comments', commentsRouter);

// Mock models
jest.mock('../../models/Comment');

describe('Comments Router', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /comments/:marketId', () => {
    it('should return comments for a market', async () => {
      const mockComments = [
        {
          commentId: 1,
          marketId: 'market1',
          author: '0x123',
          content: 'Test comment',
          timestamp: 1000,
        },
        {
          commentId: 2,
          marketId: 'market1',
          author: '0x456',
          content: 'Another comment',
          timestamp: 2000,
        },
      ];

      (Comment.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue(mockComments),
      });

      const response = await request(app).get('/comments/market1');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockComments);
      expect(Comment.find).toHaveBeenCalledWith({ marketId: 'market1' });
    });

    it('should handle errors', async () => {
      (Comment.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        lean: jest.fn().mockRejectedValue(new Error('Database error')),
      });

      const response = await request(app).get('/comments/market1');

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /comments/comment/:commentId', () => {
    it('should return a comment by ID', async () => {
      const mockComment = {
        commentId: 1,
        marketId: 'market1',
        author: '0x123',
        content: 'Test comment',
      };

      (Comment.findOne as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockComment),
      });

      const response = await request(app).get('/comments/comment/1');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockComment);
      expect(Comment.findOne).toHaveBeenCalledWith({ commentId: 1 });
    });

    it('should return 404 if comment not found', async () => {
      (Comment.findOne as jest.Mock).mockReturnValue({
        lean: jest.fn().mockResolvedValue(null),
      });

      const response = await request(app).get('/comments/comment/999');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error', 'Comment not found');
    });
  });

  describe('GET /comments/:marketId/top', () => {
    it('should return top comments by upvotes', async () => {
      const mockComments = [
        {
          commentId: 1,
          marketId: 'market1',
          upvotes: 10,
        },
        {
          commentId: 2,
          marketId: 'market1',
          upvotes: 5,
        },
      ];

      (Comment.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue(mockComments),
      });

      const response = await request(app).get('/comments/market1/top?limit=10');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockComments);
    });

    it('should use default limit if not provided', async () => {
      (Comment.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockResolvedValue([]),
      });

      await request(app).get('/comments/market1/top');

      expect(Comment.find).toHaveBeenCalled();
    });
  });

  describe('GET /comments/:marketId/stats', () => {
    it('should return comment statistics', async () => {
      (Comment.countDocuments as jest.Mock)
        .mockResolvedValueOnce(10) // totalComments
        .mockResolvedValueOnce(3); // encryptedComments

      (Comment.aggregate as jest.Mock)
        .mockResolvedValueOnce([{ total: 50 }]) // totalUpvotes
        .mockResolvedValueOnce([{ total: 1000000 }]); // totalEarnings

      const response = await request(app).get('/comments/market1/stats');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('totalComments', 10);
      expect(response.body).toHaveProperty('encryptedComments', 3);
      expect(response.body).toHaveProperty('freeComments', 7);
      expect(response.body).toHaveProperty('totalUpvotes', 50);
    });
  });
});





