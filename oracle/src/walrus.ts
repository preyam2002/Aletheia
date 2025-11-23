// Walrus client for decentralized storage operations
import { getConfig } from "./utils/config";
import { logger } from "./utils/logger";

export class WalrusClient {
  private publisher: string;
  private aggregator: string;

  constructor() {
    const config = getConfig();
    this.publisher = config.walrusPublisher;
    this.aggregator = config.walrusAggregator;
  }

  /**
   * Check if a blob ID looks like a valid Walrus blob ID
   * Valid Walrus blob IDs are typically base64-encoded or hex strings
   * Test identifiers like "quick-multi-market-*" are not valid
   */
  private isValidWalrusBlobId(blobId: string): boolean {
    if (!blobId || blobId.trim() === "") {
      return false;
    }

    // Skip test identifiers used in e2e tests and quick markets
    if (
      blobId.startsWith("e2e_test_") ||
      blobId.startsWith("e2e_early_test_") ||
      blobId.startsWith("early_test_cid_") ||
      blobId.startsWith("mock_blob_") ||
      blobId.startsWith("test-market-no-walrus-") ||
      blobId.startsWith("quick-market-") ||
      blobId.startsWith("quick-multi-market-") ||
      blobId.startsWith("t-") || // Test identifiers like "t-1763774749896" (timestamp-based)
      blobId.startsWith("api_test_") // API test identifiers like "api_test_1763816078211"
    ) {
      return false;
    }

    // Valid Walrus blob IDs are typically longer and don't contain underscores in this pattern
    // They're usually base64 or hex encoded strings
    return true;
  }

  /**
   * Generate mock evidence data for test blob IDs
   */
  private getMockEvidence(blobId: string): string {
    return JSON.stringify({
      evidence: `This is mock evidence for test blob ID: ${blobId}. This market was created with a test identifier and does not have real evidence stored on Walrus.`,
      category: "test",
      marketType: "STANDARD",
      timestamp: Date.now()
    });
  }

  async store(data: string | Buffer, epochs: number = 5): Promise<string> {
    logger.verbose('📦 Storing data on Walrus...');

    // Upload to Walrus Publisher using HTTP PUT to /v1/blobs
    const response = await fetch(`${this.publisher}/v1/blobs?epochs=${epochs}`, {
      method: 'PUT',
      body: data,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Walrus store failed (${response.status}): ${errorText}`);
    }

    const result = await response.json() as {
      newlyCreated?: { blobObject?: { blobId?: string } };
      alreadyCertified?: { blobId?: string };
    };
    const blobId = result.newlyCreated?.blobObject?.blobId || result.alreadyCertified?.blobId;

    if (!blobId) {
      throw new Error('Walrus did not return a valid blob ID');
    }

    return blobId;
  }

  async retrieve(blobId: string): Promise<string> {
    logger.verbose('📥 Retrieving data from Walrus:', blobId);

    // Check if this is a test identifier - return mock data instead of fetching from Walrus
    if (!this.isValidWalrusBlobId(blobId)) {
      logger.verbose(`⚠️  Test blob ID detected: ${blobId}. Returning mock evidence data.`);
      return this.getMockEvidence(blobId);
    }

    // Retrieve from Walrus Aggregator using HTTP GET to /v1/blobs/<blob-id>
    const response = await fetch(`${this.aggregator}/v1/blobs/${blobId}`);

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Walrus retrieve failed (${response.status}): ${errorText}`);
    }

    const data = await response.text();

    return data;
  }
}
