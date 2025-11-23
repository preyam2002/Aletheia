import request from 'supertest';
import express from 'express';
import marketsRouter from '../../routes/markets';
import Market from '../../models/Market';
import Trade from '../../models/Trade';
import ProbabilitySnapshot from '../../models/ProbabilitySnapshot';

// Create test app
const app = express();
app.use(express.json());
app.use('/markets', marketsRouter);

// Mock models
jest.mock('../../models/Market');
jest.mock('../../models/Trade');
jest.mock('../../models/ProbabilitySnapshot');

describe('Markets Router', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /markets', () => {
    it('should return all markets', async () => {
      const mockMarkets = [
        { marketId: '1', statement: 'Test Market 1', category: 'sports' },
        { marketId: '2', statement: 'Test Market 2', category: 'politics' },
      ];

      (Market.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockResolvedValue(mockMarkets),
      });

      const response = await request(app).get('/markets');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockMarkets);
    });

    it('should filter markets by category', async () => {
      const mockMarkets = [
        { marketId: '1', statement: 'Test Market', category: 'sports' },
      ];

      (Market.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockResolvedValue(mockMarkets),
      });

      const response = await request(app).get('/markets?category=sports');

      expect(response.status).toBe(200);
      expect(Market.find).toHaveBeenCalledWith({ category: 'sports' });
      expect(response.body).toEqual(mockMarkets);
    });

    it('should handle errors', async () => {
      (Market.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockRejectedValue(new Error('Database error')),
      });

      const response = await request(app).get('/markets');

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /markets/:marketId', () => {
    it('should return a market by ID', async () => {
      const mockMarket = {
        marketId: 'test-123',
        statement: 'Test Market',
        category: 'sports',
      };

      (Market.findOne as jest.Mock).mockResolvedValue(mockMarket);

      const response = await request(app).get('/markets/test-123');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockMarket);
      expect(Market.findOne).toHaveBeenCalledWith({ marketId: 'test-123' });
    });

    it('should return 404 if market not found', async () => {
      (Market.findOne as jest.Mock).mockResolvedValue(null);

      const response = await request(app).get('/markets/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error', 'Market not found');
    });

    it('should handle errors', async () => {
      (Market.findOne as jest.Mock).mockRejectedValue(new Error('Database error'));

      const response = await request(app).get('/markets/test-123');

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /markets/:marketId/trades', () => {
    it('should return trades for a market', async () => {
      const mockTrades = [
        { marketId: 'test-123', trader: '0x1', amount: 100 },
        { marketId: 'test-123', trader: '0x2', amount: 200 },
      ];

      (Trade.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockResolvedValue(mockTrades),
      });

      const response = await request(app).get('/markets/test-123/trades');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockTrades);
      expect(Trade.find).toHaveBeenCalledWith({ marketId: 'test-123' });
    });

    it('should handle errors', async () => {
      (Trade.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockRejectedValue(new Error('Database error')),
      });

      const response = await request(app).get('/markets/test-123/trades');

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /markets/:marketId/probability', () => {
    it('should return probability history', async () => {
      const mockSnapshots = [
        { timestamp: 1000, probabilityYes: 5000 },
        { timestamp: 2000, probabilityYes: 6000 },
      ];

      (ProbabilitySnapshot.find as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue(mockSnapshots),
      });

      const response = await request(app).get('/markets/test-123/probability');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockSnapshots);
    });

    it('should respect limit parameter', async () => {
      const mockSnapshots = [{ timestamp: 1000, probabilityYes: 5000 }];

      (ProbabilitySnapshot.find as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue(mockSnapshots),
      });

      const response = await request(app).get('/markets/test-123/probability?limit=50');

      expect(response.status).toBe(200);
      expect(ProbabilitySnapshot.find).toHaveBeenCalledWith({ marketId: 'test-123' });
    });
  });

  describe('GET /markets/:marketId/probability/current', () => {
    it('should return current probability for binary market', async () => {
      const mockSnapshot = {
        timestamp: 1000,
        probabilityYes: 6000,
        qYes: 100,
        qNo: 50,
      };

      (ProbabilitySnapshot.findOne as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnThis(),
        sort: jest.fn().mockResolvedValue(mockSnapshot),
      });

      const response = await request(app).get('/markets/test-123/probability/current');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('probabilityYes', 6000);
      expect(response.body).toHaveProperty('probabilityNo', 4000);
    });

    it('should return current probability for multi-outcome market', async () => {
      const mockSnapshot = {
        timestamp: 1000,
        outcomeProbabilities: [3000, 4000, 3000],
        outcomeCount: 3,
        outcomeShares: [100, 150, 100],
      };

      (ProbabilitySnapshot.findOne as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnThis(),
        sort: jest.fn().mockResolvedValue(mockSnapshot),
      });

      const response = await request(app).get('/markets/test-123/probability/current');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('outcomeProbabilities');
      expect(response.body).toHaveProperty('outcomeCount', 3);
    });

    it('should return 404 if no probability data found', async () => {
      (ProbabilitySnapshot.findOne as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnThis(),
        sort: jest.fn().mockResolvedValue(null),
      });

      const response = await request(app).get('/markets/test-123/probability/current');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error', 'No probability data found');
    });
  });
});

