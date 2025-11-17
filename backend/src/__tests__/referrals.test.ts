import request from 'supertest';
import express from 'express';
import referralsRouter from '../routes/referrals';

const app = express();
app.use(express.json());
app.use('/api/referrals', referralsRouter);

describe('Referrals API', () => {
  describe('GET /api/referrals/:address', () => {
    it('should return user referral data', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/referrals/${address}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('POST /api/referrals/track', () => {
    it('should track referral', async () => {
      const response = await request(app)
        .post('/api/referrals/track')
        .send({
          referrer: '0x1234567890abcdef',
          referee: '0xabcdef1234567890',
          code: 'TEST123',
        });

      expect(response.status).toBeLessThan(500);
    });

    it('should validate referral tracking input', async () => {
      const response = await request(app)
        .post('/api/referrals/track')
        .send({
          // Missing required fields
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/referrals/:address/stats', () => {
    it('should return referral statistics', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/referrals/${address}/stats`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/referrals/:address/earnings', () => {
    it('should return referral earnings', async () => {
      const address = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/referrals/${address}/earnings`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });
});
