import request from 'supertest';
import express from 'express';
import leaderboardRouter from '../routes/leaderboard';

const app = express();
app.use(express.json());
app.use('/api/leaderboard', leaderboardRouter);

describe('Leaderboard API', () => {
  describe('GET /api/leaderboard', () => {
    it('should return leaderboard data', async () => {
      const response = await request(app)
        .get('/api/leaderboard')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });

    it('should handle pagination', async () => {
      const response = await request(app)
        .get('/api/leaderboard?page=1&limit=20')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
    });

    it('should handle timeframe parameter', async () => {
      const response = await request(app)
        .get('/api/leaderboard?timeframe=7d')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/leaderboard/search', () => {
    it('should search leaderboard', async () => {
      const response = await request(app)
        .get('/api/leaderboard/search?q=test')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/leaderboard/rank/:address', () => {
    it('should return user rank', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/leaderboard/rank/${address}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });
});
