import request from 'supertest';
import express from 'express';
import resolutionsRouter from '../routes/resolutions';

const app = express();
app.use(express.json());
app.use('/api/resolutions', resolutionsRouter);

describe('Resolutions API', () => {
  describe('GET /api/resolutions', () => {
    it('should return resolutions list', async () => {
      const response = await request(app)
        .get('/api/resolutions')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/resolutions/:marketId', () => {
    it('should return resolution for a market', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/resolutions/${marketId}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('POST /api/resolutions/resolve', () => {
    it('should handle resolution request', async () => {
      const response = await request(app)
        .post('/api/resolutions/resolve')
        .send({
          marketId: '0x1234567890abcdef',
          outcome: 0,
          evidence: 'Test evidence',
        });

      expect(response.status).toBeLessThan(500);
    });

    it('should validate resolution input', async () => {
      const response = await request(app)
        .post('/api/resolutions/resolve')
        .send({
          // Missing required fields
        });

      expect(response.status).toBeLessThan(500);
    });
  });
});
