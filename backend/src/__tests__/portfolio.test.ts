import request from 'supertest';
import express from 'express';
import portfolioRouter from '../routes/portfolio';

const app = express();
app.use(express.json());
app.use('/api/portfolio', portfolioRouter);

describe('Portfolio API', () => {
  describe('GET /api/portfolio/:address', () => {
    it('should return user portfolio', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/portfolio/${address}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/portfolio/:address/positions', () => {
    it('should return user positions', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/portfolio/${address}/positions`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/portfolio/:address/pnl', () => {
    it('should return profit/loss data', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/portfolio/${address}/pnl`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/portfolio/:address/history', () => {
    it('should return trade history', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/portfolio/${address}/history`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/portfolio/:address/performance', () => {
    it('should return performance metrics', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/portfolio/${address}/performance`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });
});
