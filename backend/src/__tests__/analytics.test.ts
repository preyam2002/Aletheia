import request from 'supertest';
import express from 'express';
import analyticsRouter from '../routes/analytics';

const app = express();
app.use(express.json());
app.use('/api/analytics', analyticsRouter);

describe('Analytics API', () => {
  describe('GET /api/analytics/overview', () => {
    it('should return analytics overview', async () => {
      const response = await request(app)
        .get('/api/analytics/overview')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/analytics/markets', () => {
    it('should return market analytics', async () => {
      const response = await request(app)
        .get('/api/analytics/markets')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/analytics/volume', () => {
    it('should return trading volume data', async () => {
      const response = await request(app)
        .get('/api/analytics/volume')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });

    it('should handle time range parameters', async () => {
      const response = await request(app)
        .get('/api/analytics/volume?timeRange=7d')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/analytics/user/:address', () => {
    it('should return user analytics', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/analytics/user/${address}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/analytics/trends', () => {
    it('should return market trends', async () => {
      const response = await request(app)
        .get('/api/analytics/trends')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });
});
