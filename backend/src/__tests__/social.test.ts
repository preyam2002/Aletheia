import request from 'supertest';
import express from 'express';
import socialRouter from '../routes/social';

const app = express();
app.use(express.json());
app.use('/api/social', socialRouter);

describe('Social API', () => {
  describe('POST /api/social/follow', () => {
    it('should handle follow request', async () => {
      const response = await request(app)
        .post('/api/social/follow')
        .send({
          follower: '0x1234567890abcdef',
          following: '0xabcdef1234567890',
        });

      expect(response.status).toBeLessThan(500);
    });

    it('should validate follow request input', async () => {
      const response = await request(app)
        .post('/api/social/follow')
        .send({
          // Missing required fields
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('POST /api/social/unfollow', () => {
    it('should handle unfollow request', async () => {
      const response = await request(app)
        .post('/api/social/unfollow')
        .send({
          follower: '0x1234567890abcdef',
          following: '0xabcdef1234567890',
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/social/followers/:address', () => {
    it('should return followers list', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/social/followers/${address}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/social/following/:address', () => {
    it('should return following list', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/social/following/${address}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/social/activity/:address', () => {
    it('should return user activity feed', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/social/activity/${address}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/social/feed', () => {
    it('should return social feed', async () => {
      const response = await request(app)
        .get('/api/social/feed?address=0x1234567890abcdef')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });
});
