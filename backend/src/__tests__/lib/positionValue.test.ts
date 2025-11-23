import { getActualPositionValue, comparePositionValues, getBinaryPositionValues, clearPositionValueCache } from '../../lib/positionValue';
import { SuiClient } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';

// Mock SuiClient and Transaction
jest.mock('@mysten/sui/client');
jest.mock('@mysten/sui/transactions');

describe('Position Value Calculations', () => {
  const mockRpcUrl = 'https://test.sui.io';
  const mockMarketId = '0x0000000000000000000000000000000000000000000000000000000000000123';
  const mockUserAddress = '0x0000000000000000000000000000000000000000000000000000000000000abc';
  const mockPackageId = '0x0000000000000000000000000000000000000000000000000000000000000456';

  beforeEach(() => {
    jest.clearAllMocks();
    clearPositionValueCache();
  });

  describe('getActualPositionValue', () => {
    it('should return cached value if available', async () => {
      // First call to populate cache
      const mockClient = {
        devInspectTransactionBlock: jest.fn().mockResolvedValue({
          results: [{
            returnValues: [
              [new Uint8Array([100, 0, 0, 0, 0, 0, 0, 0])], // beforeFee
              [new Uint8Array([10, 0, 0, 0, 0, 0, 0, 0])], // fee
              [new Uint8Array([90, 0, 0, 0, 0, 0, 0, 0])], // afterFee
            ],
          }],
        }),
      };

      const mockTransaction = {
        setSender: jest.fn().mockReturnThis(),
        moveCall: jest.fn().mockReturnThis(),
        build: jest.fn().mockResolvedValue({} as any),
        object: jest.fn().mockReturnValue('object_ref'),
        pure: {
          address: jest.fn().mockReturnValue('address_ref'),
          u64: jest.fn().mockReturnValue('u64_ref'),
        },
      };

      (SuiClient as jest.Mock).mockImplementation(() => mockClient);
      (Transaction as unknown as jest.Mock).mockImplementation(() => mockTransaction);

      const result1 = await getActualPositionValue(
        mockRpcUrl,
        mockMarketId,
        mockUserAddress,
        0,
        mockPackageId
      );

      // Second call should use cache
      const result2 = await getActualPositionValue(
        mockRpcUrl,
        mockMarketId,
        mockUserAddress,
        0,
        mockPackageId
      );

      expect(result1).toEqual(result2);
      // Should only call devInspect once due to caching
      expect(mockClient.devInspectTransactionBlock).toHaveBeenCalledTimes(1);
    });

    it('should return null on error', async () => {
      const mockClient = {
        devInspectTransactionBlock: jest.fn().mockRejectedValue(new Error('Network error')),
      };

      const mockTransaction = {
        setSender: jest.fn().mockReturnThis(),
        moveCall: jest.fn().mockReturnThis(),
        build: jest.fn().mockResolvedValue({} as any),
        object: jest.fn().mockReturnValue('object_ref'),
        pure: {
          address: jest.fn().mockReturnValue('address_ref'),
          u64: jest.fn().mockReturnValue('u64_ref'),
        },
      };

      (SuiClient as jest.Mock).mockImplementation(() => mockClient);
      (Transaction as unknown as jest.Mock).mockImplementation(() => mockTransaction);

      const result = await getActualPositionValue(
        mockRpcUrl,
        mockMarketId,
        mockUserAddress,
        0,
        mockPackageId
      );

      expect(result).toBeNull();
    });

    it('should return null if no results', async () => {
      const mockClient = {
        devInspectTransactionBlock: jest.fn().mockResolvedValue({
          results: [],
        }),
      };

      const mockTransaction = {
        setSender: jest.fn().mockReturnThis(),
        moveCall: jest.fn().mockReturnThis(),
        build: jest.fn().mockResolvedValue({} as any),
        object: jest.fn().mockReturnValue('object_ref'),
        pure: {
          address: jest.fn().mockReturnValue('address_ref'),
          u64: jest.fn().mockReturnValue('u64_ref'),
        },
      };

      (SuiClient as jest.Mock).mockImplementation(() => mockClient);
      (Transaction as unknown as jest.Mock).mockImplementation(() => mockTransaction);

      const result = await getActualPositionValue(
        mockRpcUrl,
        mockMarketId,
        mockUserAddress,
        0,
        mockPackageId
      );

      expect(result).toBeNull();
    });
  });

  describe('comparePositionValues', () => {
    it('should calculate difference correctly', () => {
      const userShares = 1000000000; // 1 SUI in MIST
      const probability = 6667; // 66.67% in basis points
      const actualValue = 700000000; // 0.7 SUI

      const result = comparePositionValues(userShares, probability, actualValue);

      expect(result.approximation).toBe(666700000); // shares * probability / 10000
      expect(result.actual).toBe(actualValue);
      expect(result.difference).toBe(actualValue - result.approximation);
      expect(result.isOvervalued).toBe(true);
      expect(result.isUndervalued).toBe(false);
    });

    it('should handle zero approximation', () => {
      const result = comparePositionValues(0, 5000, 1000000);

      expect(result.approximation).toBe(0);
      expect(result.differencePercent).toBe(0);
    });
  });

  describe('getBinaryPositionValues', () => {
    it('should return both YES and NO position values', async () => {
      const mockClient = {
        devInspectTransactionBlock: jest.fn()
          .mockResolvedValueOnce({
            results: [{
              returnValues: [
                [new Uint8Array([100, 0, 0, 0, 0, 0, 0, 0])],
                [new Uint8Array([10, 0, 0, 0, 0, 0, 0, 0])],
                [new Uint8Array([90, 0, 0, 0, 0, 0, 0, 0])],
              ],
            }],
          })
          .mockResolvedValueOnce({
            results: [{
              returnValues: [
                [new Uint8Array([50, 0, 0, 0, 0, 0, 0, 0])],
                [new Uint8Array([5, 0, 0, 0, 0, 0, 0, 0])],
                [new Uint8Array([45, 0, 0, 0, 0, 0, 0, 0])],
              ],
            }],
          }),
      };

      const mockTransaction = {
        setSender: jest.fn().mockReturnThis(),
        moveCall: jest.fn().mockReturnThis(),
        build: jest.fn().mockResolvedValue({} as any),
        object: jest.fn().mockReturnValue('object_ref'),
        pure: {
          address: jest.fn().mockReturnValue('address_ref'),
          u64: jest.fn().mockReturnValue('u64_ref'),
        },
      };

      (SuiClient as jest.Mock).mockImplementation(() => mockClient);
      (Transaction as unknown as jest.Mock).mockImplementation(() => mockTransaction);

      const result = await getBinaryPositionValues(
        mockRpcUrl,
        mockMarketId,
        mockUserAddress,
        mockPackageId
      );

      expect(result).not.toBeNull();
      expect(result?.yes).not.toBeNull();
      expect(result?.no).not.toBeNull();
      expect(result?.total).toBe(135); // 90 + 45
    });

    it('should return null on error', async () => {
      const mockClient = {
        devInspectTransactionBlock: jest.fn().mockRejectedValue(new Error('Error')),
      };

      const mockTransaction = {
        setSender: jest.fn().mockReturnThis(),
        moveCall: jest.fn().mockReturnThis(),
        build: jest.fn().mockResolvedValue({} as any),
        object: jest.fn().mockReturnValue('object_ref'),
        pure: {
          address: jest.fn().mockReturnValue('address_ref'),
          u64: jest.fn().mockReturnValue('u64_ref'),
        },
      };

      (SuiClient as jest.Mock).mockImplementation(() => mockClient);
      (Transaction as unknown as jest.Mock).mockImplementation(() => mockTransaction);

      const result = await getBinaryPositionValues(
        mockRpcUrl,
        mockMarketId,
        mockUserAddress,
        mockPackageId
      );

      expect(result).toBeNull();
    });
  });
});

