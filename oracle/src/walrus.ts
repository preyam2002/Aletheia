// Walrus client for decentralized storage operations
export class WalrusClient {
  private publisher: string;
  private aggregator: string;

  constructor() {
    this.publisher = process.env.WALRUS_PUBLISHER || 'https://publisher.walrus-testnet.walrus.space';
    this.aggregator = process.env.WALRUS_AGGREGATOR || 'https://aggregator.walrus-testnet.walrus.space';
  }

  async store(data: string | Buffer, epochs: number = 5): Promise<string> {
    console.log('📦 Storing data on Walrus...');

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
    console.log('📥 Retrieving data from Walrus:', blobId);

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
