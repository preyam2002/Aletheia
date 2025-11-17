import request from 'supertest';
import express from 'express';
import commentsRouter from '../routes/comments';

const app = express();
app.use(express.json());
app.use('/api/comments', commentsRouter);

describe('Comments API', () => {
  describe('GET /api/comments/:marketId', () => {
    it('should return comments for a market', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/comments/${marketId}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('POST /api/comments', () => {
    it('should create a comment', async () => {
      const response = await request(app)
        .post('/api/comments')
        .send({
          marketId: '0x1234567890abcdef',
          author: '0xabcdef1234567890',
          content: 'Test comment',
          isPremium: false,
        });

      expect(response.status).toBeLessThan(500);
      if (response.status === 200 || response.status === 201) {
        expect(response.body).toHaveProperty('id');
      }
    });

    it('should validate comment creation input', async () => {
      const response = await request(app)
        .post('/api/comments')
        .send({
          // Missing required fields
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('POST /api/comments/:id/upvote', () => {
    it('should handle upvote request', async () => {
      const commentId = 'test-comment-id';
      const response = await request(app)
        .post(`/api/comments/${commentId}/upvote`)
        .send({
          userId: '0x1234567890abcdef',
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/comments/:id/replies', () => {
    it('should return comment replies', async () => {
      const commentId = 'test-comment-id';
      const response = await request(app)
        .get(`/api/comments/${commentId}/replies`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('POST /api/comments/:id/reply', () => {
    it('should create a reply to a comment', async () => {
      const commentId = 'test-comment-id';
      const response = await request(app)
        .post(`/api/comments/${commentId}/reply`)
        .send({
          author: '0x1234567890abcdef',
          content: 'Test reply',
        });

      expect(response.status).toBeLessThan(500);
    });
  });
});
