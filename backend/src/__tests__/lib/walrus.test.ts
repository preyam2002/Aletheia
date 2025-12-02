import { retrieveFromWalrus, getMarketCategory, getMarketEvidence } from '../../lib/walrus';

// Mock fetch globally
global.fetch = jest.fn();

describe('Walrus Client', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('retrieveFromWalrus', () => {
    it('should retrieve data from Walrus successfully', async () => {
      const mockBlobId = 'valid-blob-id-12345';
      const mockData = '{"test": "data"}';

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        text: async () => mockData,
      });

      const result = await retrieveFromWalrus(mockBlobId);

      expect(result).toBe(mockData);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/v1/blobs/${mockBlobId}`)
      );
    });

    it('should throw error for invalid blob IDs', async () => {
      const invalidIds = [
        'e2e_test_123',
        'e2e_early_test_456',
        'early_test_cid_789',
        'mock_blob_abc',
        'test-market-no-walrus-123',
        'quick-market-456',
        't-1234567890',
        'api_test_1234567890',
      ];

      for (const invalidId of invalidIds) {
        await expect(retrieveFromWalrus(invalidId)).rejects.toThrow(
          'Invalid Walrus blob ID format'
        );
      }
    });

    it('should throw error when Walrus returns non-ok response', async () => {
      const mockBlobId = 'valid-blob-id';
      const errorText = 'Not found';

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => errorText,
      });

      await expect(retrieveFromWalrus(mockBlobId)).rejects.toThrow(
        'Walrus retrieve failed'
      );
    });

    it('should throw error for empty blob ID', async () => {
      await expect(retrieveFromWalrus('')).rejects.toThrow();
      await expect(retrieveFromWalrus('   ')).rejects.toThrow();
    });
  });

  describe('getMarketCategory', () => {
    it('should extract category from evidence JSON', async () => {
      const mockBlobId = 'valid-blob-id';
      const mockEvidence = { category: 'sports', description: 'test' };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        text: async () => JSON.stringify(mockEvidence),
      });

      const category = await getMarketCategory(mockBlobId);

      expect(category).toBe('sports');
    });

    it('should return undefined if category is missing', async () => {
      const mockBlobId = 'valid-blob-id';
      const mockEvidence = { description: 'test' };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        text: async () => JSON.stringify(mockEvidence),
      });

      const category = await getMarketCategory(mockBlobId);

      expect(category).toBeUndefined();
    });

    it('should return undefined on error', async () => {
      const mockBlobId = 'invalid-blob-id';

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => 'Not found',
      });

      const category = await getMarketCategory(mockBlobId);

      expect(category).toBeUndefined();
    });
  });

  describe('getMarketEvidence', () => {
    it('should return parsed evidence JSON', async () => {
      const mockBlobId = 'valid-blob-id';
      const mockEvidence = { category: 'sports', description: 'test', data: 'value' };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        text: async () => JSON.stringify(mockEvidence),
      });

      const evidence = await getMarketEvidence(mockBlobId);

      expect(evidence).toEqual(mockEvidence);
    });

    it('should return undefined on error', async () => {
      const mockBlobId = 'invalid-blob-id';

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => 'Not found',
      });

      const evidence = await getMarketEvidence(mockBlobId);

      expect(evidence).toBeUndefined();
    });
  });
});





