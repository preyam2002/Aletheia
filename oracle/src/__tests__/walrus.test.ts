import { WalrusClient } from '../walrus';

// Mock fetch globally
global.fetch = jest.fn();

describe('WalrusClient', () => {
  let walrusClient: WalrusClient;

  beforeEach(() => {
    jest.clearAllMocks();
    walrusClient = new WalrusClient();
  });

  describe('retrieve', () => {
    it('should retrieve data from Walrus successfully', async () => {
      const mockBlobId = 'valid-blob-id-12345';
      const mockData = '{"test": "data"}';

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        text: async () => mockData,
      });

      const result = await walrusClient.retrieve(mockBlobId);

      expect(result).toBe(mockData);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/v1/blobs/${mockBlobId}`)
      );
    });

    it('should return mock evidence for test blob IDs', async () => {
      const testBlobIds = [
        'e2e_test_123',
        'e2e_early_test_456',
        'quick-market-789',
        'quick-multi-market-abc',
        't-1234567890',
        'api_test_1234567890',
      ];

      for (const testBlobId of testBlobIds) {
        const result = await walrusClient.retrieve(testBlobId);
        const parsed = JSON.parse(result);

        expect(parsed).toHaveProperty('evidence');
        expect(parsed).toHaveProperty('category', 'test');
        expect(parsed.evidence).toContain(testBlobId);
      }

      // Should not call fetch for test IDs
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('should throw error when Walrus returns non-ok response', async () => {
      const mockBlobId = 'valid-blob-id';
      const errorText = 'Not found';

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => errorText,
      });

      await expect(walrusClient.retrieve(mockBlobId)).rejects.toThrow(
        'Walrus retrieve failed'
      );
    });

    it('should handle empty blob ID', async () => {
      // Empty blob ID should be treated as invalid
      const result = await walrusClient.retrieve('');
      const parsed = JSON.parse(result);

      expect(parsed).toHaveProperty('category', 'test');
    });
  });

  describe('store', () => {
    it('should store data on Walrus successfully', async () => {
      const mockData = 'test data';
      const mockBlobId = 'new-blob-id-12345';

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          newlyCreated: {
            blobObject: {
              blobId: mockBlobId,
            },
          },
        }),
      });

      const result = await walrusClient.store(mockData);

      expect(result).toBe(mockBlobId);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/v1/blobs'),
        expect.objectContaining({
          method: 'PUT',
          body: mockData,
        })
      );
    });

    it('should handle already certified blob', async () => {
      const mockData = 'test data';
      const mockBlobId = 'existing-blob-id';

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          alreadyCertified: {
            blobId: mockBlobId,
          },
        }),
      });

      const result = await walrusClient.store(mockData);

      expect(result).toBe(mockBlobId);
    });

    it('should throw error when store fails', async () => {
      const mockData = 'test data';
      const errorText = 'Storage failed';

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => errorText,
      });

      await expect(walrusClient.store(mockData)).rejects.toThrow(
        'Walrus store failed'
      );
    });

    it('should throw error when blob ID is missing in response', async () => {
      const mockData = 'test data';

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({}),
      });

      await expect(walrusClient.store(mockData)).rejects.toThrow(
        'Walrus did not return a valid blob ID'
      );
    });

    it('should use custom epochs parameter', async () => {
      const mockData = 'test data';
      const mockBlobId = 'new-blob-id';
      const epochs = 10;

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          newlyCreated: {
            blobObject: {
              blobId: mockBlobId,
            },
          },
        }),
      });

      await walrusClient.store(mockData, epochs);

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining(`epochs=${epochs}`),
        expect.any(Object)
      );
    });
  });
});





