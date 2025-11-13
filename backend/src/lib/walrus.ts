// Walrus client for backend evidence retrieval

const WALRUS_AGGREGATOR =
  process.env.WALRUS_AGGREGATOR ||
  "https://aggregator.walrus-testnet.walrus.space";

/**
 * Retrieve data from Walrus by CID
 */
export async function retrieveFromWalrus(blobId: string): Promise<string> {
  console.log("📥 Retrieving from Walrus:", blobId);

  // Retrieve from Walrus Aggregator using HTTP GET to /v1/blobs/<blob-id>
  const response = await fetch(`${WALRUS_AGGREGATOR}/v1/blobs/${blobId}`);

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Walrus retrieve failed (${response.status}): ${errorText}`
    );
  }

  const content = await response.text();

  console.log("✅ Retrieved from Walrus");

  return content;
}

/**
 * Parse evidence JSON from Walrus and extract category
 */
export async function getMarketCategory(
  walrusCid: string
): Promise<string | undefined> {
  try {
    const evidenceJson = await retrieveFromWalrus(walrusCid);
    const evidence = JSON.parse(evidenceJson);
    return evidence.category;
  } catch (error) {
    console.error("Error fetching category from Walrus:", error);
    return undefined;
  }
}

/**
 * Parse evidence JSON from Walrus and extract privacy settings
 */
export async function getMarketPrivacySettings(walrusCid: string): Promise<{
  privacyMode?: string;
  sealEnabled?: boolean;
  nautilusEnabled?: boolean;
  anonymizeTraders?: boolean;
}> {
  try {
    const evidenceJson = await retrieveFromWalrus(walrusCid);
    const evidence = JSON.parse(evidenceJson);
    return {
      privacyMode: evidence.privacyMode,
      sealEnabled: evidence.sealEnabled,
      nautilusEnabled: evidence.nautilusEnabled,
      anonymizeTraders: evidence.anonymizeTraders,
    };
  } catch (error) {
    console.error("Error fetching privacy settings from Walrus:", error);
    return {};
  }
}
