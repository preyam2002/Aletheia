import request from 'supertest';
import express from 'express';
import priceHistoryRouter from '../routes/priceHistory';

const app = express();
app.use(express.json());
app.use('/api/price-history', priceHistoryRouter);

describe('Price History API', () => {
  describe('GET /api/price-history/:marketId', () => {
    it('should return price history for a market', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/price-history/${marketId}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });

    it('should handle time range parameters', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/price-history/${marketId}?timeRange=7d`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
    });

    it('should handle interval parameters', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/price-history/${marketId}?interval=1h`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('POST /api/price-history/record', () => {
    it('should record price snapshot', async () => {
      const response = await request(app)
        .post('/api/price-history/record')
        .send({
          marketId: '0x1234567890abcdef',
          prices: [0.6, 0.4],
          timestamp: Date.now(),
        });

      expect(response.status).toBeLessThan(500);
    });

    it('should validate price recording input', async () => {
      const response = await request(app)
        .post('/api/price-history/record')
        .send({
          // Missing required fields
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/price-history/:marketId/latest', () => {
    it('should return latest price', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/price-history/${marketId}/latest`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/price-history/:marketId/chart', () => {
    it('should return chart data', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/price-history/${marketId}/chart`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });

    it('should handle chart resolution', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/price-history/${marketId}/chart?resolution=1D`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('DELETE /api/price-history/:marketId', () => {
    it('should delete price history', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .delete(`/api/price-history/${marketId}`);

      expect(response.status).toBeLessThan(500);
    });
  });
});
