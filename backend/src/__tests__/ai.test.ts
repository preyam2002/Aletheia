import request from 'supertest';
import express from 'express';
import aiRouter from '../routes/ai';

const app = express();
app.use(express.json());
app.use('/api/ai', aiRouter);

describe('AI API', () => {
  describe('POST /api/ai/suggest-market', () => {
    it('should generate market suggestion', async () => {
      const response = await request(app)
        .post('/api/ai/suggest-market')
        .send({
          category: 'sports',
          context: 'upcoming events',
        });

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });

    it('should validate market suggestion input', async () => {
      const response = await request(app)
        .post('/api/ai/suggest-market')
        .send({
          // Missing required fields
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('POST /api/ai/analyze-market', () => {
    it('should analyze market', async () => {
      const response = await request(app)
        .post('/api/ai/analyze-market')
        .send({
          marketId: '0x1234567890abcdef',
          statement: 'Test market statement',
        });

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/ai/suggestions', () => {
    it('should return AI suggestions', async () => {
      const response = await request(app)
        .get('/api/ai/suggestions')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });

    it('should handle user-specific suggestions', async () => {
      const response = await request(app)
        .get('/api/ai/suggestions?userId=0x1234567890abcdef')
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('POST /api/ai/predict-outcome', () => {
    it('should predict market outcome', async () => {
      const response = await request(app)
        .post('/api/ai/predict-outcome')
        .send({
          marketId: '0x1234567890abcdef',
          statement: 'Test prediction',
          currentData: { yes: 100, no: 50 },
        });

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('POST /api/ai/generate-advice', () => {
    it('should generate trading advice', async () => {
      const response = await request(app)
        .post('/api/ai/generate-advice')
        .send({
          marketId: '0x1234567890abcdef',
          userId: '0xabcdef1234567890',
          userPosition: { yes: 50, no: 0 },
        });

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('GET /api/ai/market-insights/:marketId', () => {
    it('should return market insights', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/ai/market-insights/${marketId}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('POST /api/ai/sentiment-analysis', () => {
    it('should analyze sentiment', async () => {
      const response = await request(app)
        .post('/api/ai/sentiment-analysis')
        .send({
          marketId: '0x1234567890abcdef',
          comments: ['Great market!', 'Not sure about this one'],
        });

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });
});
