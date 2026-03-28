import { renderHook, waitFor } from '@testing-library/react';
import { useMarkets } from '@/hooks/useMarkets';

// Mock fetch
global.fetch = jest.fn();

describe('useMarkets', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should fetch markets successfully', async () => {
    const now = Date.now();
    const mockMarkets = [
      {
        marketId: '1',
        statement: 'Test Market 1',
        creator: '0x123',
        createdAt: now + 1000,
        closeTime: Date.now() + 86400000,
        resolveTime: Date.now() + 86400000,
        walrusCid: 'cid1',
        liquidityParam: 100000000000,
        qYes: 100,
        qNo: 50,
        isResolved: false,
        probabilityYes: 6667,
      },
      {
        marketId: '2',
        statement: 'Test Market 2',
        creator: '0x456',
        createdAt: now,
        closeTime: Date.now() + 86400000,
        resolveTime: Date.now() + 86400000,
        walrusCid: 'cid2',
        liquidityParam: 100000000000,
        qYes: 200,
        qNo: 100,
        isResolved: false,
        probabilityYes: 6667,
      },
    ];

    // Mock fetch to handle different URLs
    (global.fetch as jest.Mock).mockImplementation((url: string) => {
      if (url.includes('/api/markets') && !url.includes('/probability')) {
        // Main markets endpoint
        return Promise.resolve({
          ok: true,
          json: async () => mockMarkets,
        });
      } else if (url.includes('/probability')) {
        // Probability endpoint
        return Promise.resolve({
          ok: true,
          json: async () => ({
            probabilityYes: 6667,
            qYes: 100,
            qNo: 50,
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    const { result } = renderHook(() => useMarkets());

    await waitFor(() => {
      expect(result.current.markets).toHaveLength(2);
    });

    expect(result.current.markets[0].statement).toBe('Test Market 1');
    expect(result.current.markets[1].statement).toBe('Test Market 2');
  });

  it('should handle fetch errors', async () => {
    // Mock fetch to always reject (this will be caught by withRetry and eventually throw)
    (global.fetch as jest.Mock).mockImplementation(() => 
      Promise.reject(new Error('Network error'))
    );

    const { result } = renderHook(() => useMarkets());

    await waitFor(() => {
      expect(result.current.error).toBeTruthy();
    }, { timeout: 10000 }); // Increased timeout to account for retry delays
  });

  it('should fetch markets with categories', async () => {
    const mockMarkets = [
      {
        marketId: '1',
        statement: 'Sports Market',
        category: 'sports',
        creator: '0x123',
        createdAt: Date.now(),
        closeTime: Date.now() + 86400000,
        resolveTime: Date.now() + 86400000,
        walrusCid: 'cid1',
        liquidityParam: 100000000000,
        qYes: 100,
        qNo: 50,
        isResolved: false,
        probabilityYes: 6667,
      },
      {
        marketId: '2',
        statement: 'Politics Market',
        category: 'politics',
        creator: '0x456',
        createdAt: Date.now(),
        closeTime: Date.now() + 86400000,
        resolveTime: Date.now() + 86400000,
        walrusCid: 'cid2',
        liquidityParam: 100000000000,
        qYes: 200,
        qNo: 100,
        isResolved: false,
        probabilityYes: 6667,
      },
    ];

    // Mock fetch to handle different URLs
    (global.fetch as jest.Mock).mockImplementation((url: string) => {
      if (url.includes('/api/markets') && !url.includes('/probability')) {
        // Main markets endpoint
        return Promise.resolve({
          ok: true,
          json: async () => mockMarkets,
        });
      } else if (url.includes('/probability')) {
        // Probability endpoint
        return Promise.resolve({
          ok: true,
          json: async () => ({
            probabilityYes: 6667,
            qYes: 100,
            qNo: 50,
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    const { result } = renderHook(() => useMarkets());

    await waitFor(() => {
      expect(result.current.markets.length).toBeGreaterThan(0);
    });

    // Verify that markets with categories are included
    expect(result.current.markets.some(m => m.category === 'sports')).toBe(true);
  });

  it('should handle loading state', () => {
    (global.fetch as jest.Mock).mockImplementation(
      () => new Promise(() => {}) // Never resolves
    );

    const { result } = renderHook(() => useMarkets());

    expect(result.current.loading).toBe(true);
  });
});
