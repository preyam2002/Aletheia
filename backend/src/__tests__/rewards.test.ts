import request from 'supertest';
import express from 'express';
import rewardsRouter from '../routes/rewards';

const app = express();
app.use(express.json());
app.use('/api/rewards', rewardsRouter);

describe('Rewards API', () => {
  describe('GET /api/rewards/:address', () => {
    it('should return user rewards', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/rewards/${address}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/rewards/:address/total', () => {
    it('should return total rewards', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/rewards/${address}/total`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/rewards/:address/pending', () => {
    it('should return pending rewards', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/rewards/${address}/pending`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('POST /api/rewards/claim', () => {
    it('should handle reward claim', async () => {
      const response = await request(app)
        .post('/api/rewards/claim')
        .send({
          address: '0x1234567890abcdef',
          rewardId: 'test-reward-id',
        });

      expect(response.status).toBeLessThan(500);
    });
  });
});
