import { ResolutionService } from '../resolution';
import { SuiClient } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

// Mock dependencies
jest.mock('../utils/keypair');
jest.mock('../utils/config');
jest.mock('../utils/constants', () => ({
  CLOCK_OBJECT_ID: '0x0000000000000000000000000000000000000000000000000000000000000006',
  GAS_COIN_ID: '0x0000000000000000000000000000000000000000000000000000000000000001',
}));
jest.mock('../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    verbose: jest.fn(),
    warn: jest.fn(),
  },
}));

describe('ResolutionService', () => {
  let mockSuiClient: jest.Mocked<SuiClient>;
  let mockKeypair: Ed25519Keypair;
  let resolutionService: ResolutionService;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    // Mock keypair
    mockKeypair = {
      getPublicKey: jest.fn(),
    } as any;

    // Mock SuiClient
    mockSuiClient = {
      getObject: jest.fn(),
      signAndExecuteTransaction: jest.fn(),
    } as any;

    // Mock keypair loading
    const { loadKeypairFromEnv } = require('../utils/keypair');
    loadKeypairFromEnv.mockReturnValue(mockKeypair);

    // Mock config
    const { getConfig } = require('../utils/config');
    getConfig.mockReturnValue({
      packageId: '0xtest',
      oracleCapId: '0xcap',
    });

    resolutionService = new ResolutionService(mockSuiClient);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('submitResolution', () => {
    it('should submit resolution successfully', async () => {
      const mockGasCoin = {
        data: {
          version: '1',
          digest: '0x0000000000000000000000000000000000000000000000000000000000000000',
        },
      };

      const mockTxResult = {
        digest: 'tx-digest-123',
        effects: {
          status: { status: 'success' },
        },
      };

      (mockSuiClient.getObject as jest.Mock).mockResolvedValue(mockGasCoin);
      (mockSuiClient.signAndExecuteTransaction as jest.Mock).mockResolvedValue(mockTxResult);

      const result = await resolutionService.submitResolution('0xmarket', 0, 0.95);

      expect(result).toBe('tx-digest-123');
      expect(mockSuiClient.signAndExecuteTransaction).toHaveBeenCalled();
    });

    it('should throw error for invalid outcome index', async () => {
      await expect(
        resolutionService.submitResolution('0xmarket', -1, 0.95)
      ).rejects.toThrow('Invalid winning outcome index');
    });

    it('should throw error if ORACLE_CAP_ID not set', async () => {
      const { getConfig } = require('../utils/config');
      getConfig.mockReturnValue({
        packageId: '0xtest',
        oracleCapId: null,
      });

      await expect(
        resolutionService.submitResolution('0xmarket', 0, 0.95)
      ).rejects.toThrow('ORACLE_CAP_ID not set');
    });

    it('should retry on gas coin version mismatch', async () => {
      const mockGasCoin = {
        data: {
          version: '1',
          digest: '0x0000000000000000000000000000000000000000000000000000000000000000',
        },
      };

      const mockTxResult = {
        digest: 'tx-digest-123',
        effects: {
          status: { status: 'success' },
        },
      };

      (mockSuiClient.getObject as jest.Mock).mockResolvedValue(mockGasCoin);
      
      // First call fails with version mismatch, second succeeds
      let callCount = 0;
      (mockSuiClient.signAndExecuteTransaction as jest.Mock).mockImplementation(async () => {
        callCount++;
        if (callCount === 1) {
          const error = new Error('Object is not available for consumption. current version: 2');
          return Promise.reject(error);
        }
        return Promise.resolve(mockTxResult);
      });

      const resultPromise = resolutionService.submitResolution('0xmarket', 0, 0.95);
      
      // Advance timers to handle the retry delay (1000ms)
      await jest.advanceTimersByTimeAsync(2000);
      
      const result = await resultPromise;

      expect(result).toBe('tx-digest-123');
      expect(mockSuiClient.signAndExecuteTransaction).toHaveBeenCalledTimes(2);
    });
  });
});

