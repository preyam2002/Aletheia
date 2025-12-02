import request from 'supertest';
import express from 'express';
import usersRouter from '../../routes/users';
import Trade from '../../models/Trade';
import Market from '../../models/Market';
import { Position } from '../../models/Position';

// Create test app
const app = express();
app.use(express.json());
app.use('/users', usersRouter);

// Mock models
jest.mock('../../models/Trade');
jest.mock('../../models/Market');
jest.mock('../../models/Position');

describe('Users Router', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /users/:address/earnings', () => {
    it('should calculate user earnings correctly', async () => {
      const mockTrades = [
        {
          marketId: 'market1',
          trader: '0x123',
          cost: 1000000000, // 1 SUI in MIST
          isSell: false,
          timestamp: 1000,
        },
        {
          marketId: 'market1',
          trader: '0x123',
          cost: 500000000, // 0.5 SUI refund
          isSell: true,
          timestamp: 2000,
        },
      ];

      const mockPositions = [
        {
          marketId: 'market1',
          trader: '0x123',
          marketStatus: 'resolved',
          totalCost: 500000000, // Net cost after sell
        },
      ];

      const mockMarkets = [
        {
          marketId: 'market1',
          statement: 'Test Market',
          isResolved: true,
          outcome: true,
          resolveTime: 3000,
        },
      ];

      (Trade.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockResolvedValue(mockTrades),
      });

      (Position.find as jest.Mock).mockResolvedValue(mockPositions);
      (Market.find as jest.Mock).mockResolvedValue(mockMarkets);

      const response = await request(app).get('/users/0x123/earnings');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('totalEarnings');
      expect(response.body).toHaveProperty('totalCost');
      expect(response.body).toHaveProperty('netProfit');
    });

    it('should handle user with no trades', async () => {
      (Trade.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockResolvedValue([]),
      });

      (Position.find as jest.Mock).mockResolvedValue([]);
      (Market.find as jest.Mock).mockResolvedValue([]);

      const response = await request(app).get('/users/0x123/earnings');

      expect(response.status).toBe(200);
      expect(response.body.totalEarnings).toBe(0);
      expect(response.body.totalCost).toBe(0);
    });

    it('should handle errors', async () => {
      (Trade.find as jest.Mock).mockReturnValue({
        sort: jest.fn().mockRejectedValue(new Error('Database error')),
      });

      const response = await request(app).get('/users/0x123/earnings');

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });
  });
});





