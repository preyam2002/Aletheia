// Walrus client for frontend evidence uploads

// Official Walrus testnet endpoints
const WALRUS_PUBLISHER = process.env.NEXT_PUBLIC_WALRUS_PUBLISHER || 'https://publisher.walrus-testnet.walrus.space';
const WALRUS_AGGREGATOR = process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR || 'https://aggregator.walrus-testnet.walrus.space';

export interface UploadResult {
  cid: string;
  size: number;
  url: string;
}

/**
 * Upload evidence to Walrus decentralized storage
 * Uses Next.js API route to proxy the request and avoid CORS issues
 */
export async function uploadToWalrus(data: string | File, epochs: number = 5): Promise<UploadResult> {
  console.log('📦 Uploading to Walrus testnet...');

  let uploadData: string;
  let isBase64 = false;
  let size: number;

  if (typeof data === 'string') {
    uploadData = data;
    size = data.length;
  } else {
    // Convert File to base64 string for JSON transmission
    uploadData = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // Remove data URL prefix if present
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(data);
    });
    isBase64 = true;
    size = data.size;
  }

  // Use Next.js API route to proxy the request (avoids CORS issues)
  const response = await fetch('/api/walrus/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      data: uploadData,
      epochs: epochs,
      isBase64: isBase64,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.error || `Walrus upload failed (${response.status})`);
  }

  const uploadResult: UploadResult = await response.json();

  console.log('✅ Uploaded to Walrus:', uploadResult);

  return uploadResult;
}

/**
 * Retrieve data from Walrus by CID
 */
export async function retrieveFromWalrus(blobId: string): Promise<string> {
  console.log('📥 Retrieving from Walrus:', blobId);

  // Retrieve from Walrus Aggregator using HTTP GET to /v1/blobs/<blob-id>
  const response = await fetch(`${WALRUS_AGGREGATOR}/v1/blobs/${blobId}`);

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Walrus retrieve failed (${response.status}): ${errorText}`);
  }

  const content = await response.text();

  console.log('✅ Retrieved from Walrus');

  return content;
}

/**
 * Alias for retrieveFromWalrus for better naming consistency
 */
export async function fetchFromWalrus(blobId: string): Promise<string> {
  return retrieveFromWalrus(blobId);
}
