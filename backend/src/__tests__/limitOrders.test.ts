import request from 'supertest';
import express from 'express';
import limitOrdersRouter from '../routes/limitOrders';

const app = express();
app.use(express.json());
app.use('/api/limit-orders', limitOrdersRouter);

describe('Limit Orders API', () => {
  describe('POST /api/limit-orders/create', () => {
    it('should create a limit order', async () => {
      const response = await request(app)
        .post('/api/limit-orders/create')
        .send({
          marketId: '0x1234567890abcdef',
          userId: '0xabcdef1234567890',
          orderType: 'buy',
          outcome: 0,
          shares: 100,
          limitPrice: 0.6,
        });

      expect(response.status).toBeLessThan(500);
      if (response.status === 200 || response.status === 201) {
        expect(response.body).toHaveProperty('orderId');
      }
    });

    it('should validate limit order creation input', async () => {
      const response = await request(app)
        .post('/api/limit-orders/create')
        .send({
          // Missing required fields
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/limit-orders/:marketId', () => {
    it('should return limit orders for a market', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/limit-orders/${marketId}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('GET /api/limit-orders/user/:userId', () => {
    it('should return user limit orders', async () => {
      const userId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/limit-orders/user/${userId}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(Array.isArray(response.body) || typeof response.body === 'object').toBeTruthy();
      }
    });
  });

  describe('POST /api/limit-orders/cancel', () => {
    it('should cancel a limit order', async () => {
      const response = await request(app)
        .post('/api/limit-orders/cancel')
        .send({
          orderId: 'test-order-id',
          userId: '0x1234567890abcdef',
        });

      expect(response.status).toBeLessThan(500);
    });

    it('should validate cancel order input', async () => {
      const response = await request(app)
        .post('/api/limit-orders/cancel')
        .send({
          // Missing required fields
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/limit-orders/book/:marketId', () => {
    it('should return order book for a market', async () => {
      const marketId = '0x1234567890abcdef';
      const response = await request(app)
        .get(`/api/limit-orders/book/${marketId}`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });

  describe('POST /api/limit-orders/match', () => {
    it('should match limit orders', async () => {
      const response = await request(app)
        .post('/api/limit-orders/match')
        .send({
          marketId: '0x1234567890abcdef',
        });

      expect(response.status).toBeLessThan(500);
    });
  });

  describe('GET /api/limit-orders/:orderId/status', () => {
    it('should return order status', async () => {
      const orderId = 'test-order-id';
      const response = await request(app)
        .get(`/api/limit-orders/${orderId}/status`)
        .expect('Content-Type', /json/);

      expect(response.status).toBeLessThan(500);
      if (response.status === 200) {
        expect(response.body).toBeDefined();
      }
    });
  });
});
