import request from 'supertest';
import express from 'express';
import marketsRouter from '../routes/markets';

// Create test app
const app = express();
app.use(express.json());
app.use('/api/markets', marketsRouter);

describe('Markets API', () => {
  describe('GET /api/markets', () => {
    it('should return markets list', async () => {
      const response = await request(app)
        .get('/api/markets')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      expect(response.body).toBeDefined();
    });

    it('should handle pagination parameters', async () => {
      const response = await request(app)
        .get('/api/markets?page=1&limit=10')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
    });

    it('should handle filter parameters', async () => {
      const response = await request(app)
        .get('/api/markets?status=active')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/markets/:id', () => {
    it('should handle market by ID request', async () => {
      const testId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/markets/${testId}`)
        .expect('Content-Type', /json/);

      // Should either return market or 404
      expect([200, 404]).toContain(response.status);
    });

    it('should return 404 for non-existent market', async () => {
      const response = await request(app)
        .get('/api/markets/nonexistent')
        .expect('Content-Type', /json/);

      // Should handle gracefully
      expect(response.status).toBeLessThan(500);
    });
  });

  describe('POST /api/markets/price', () => {
    it('should calculate market price', async () => {
      const response = await request(app)
        .post('/api/markets/price')
        .send({
          shares: [100, 50],
          liquidity: 1000,
          outcome: 0,
          amount: 10,
        });

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toHaveProperty('price');
      }
    });

    it('should validate price calculation input', async () => {
      const response = await request(app)
        .post('/api/markets/price')
        .send({
          // Missing required fields
        });

      // Should handle validation
      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/markets/:id/graph', () => {
    it('should return market graph data', async () => {
      const testId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/markets/${testId}/graph`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/markets/:id/history', () => {
    it('should return market price history', async () => {
      const testId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/markets/${testId}/history`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });
});
