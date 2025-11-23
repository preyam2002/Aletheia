// Walrus client for backend evidence retrieval

const WALRUS_AGGREGATOR =
  process.env.WALRUS_AGGREGATOR ||
  "https://aggregator.walrus-testnet.walrus.space";

/**
 * Check if a blob ID looks like a valid Walrus blob ID
 * Valid Walrus blob IDs are typically base64-encoded or hex strings
 * Test identifiers like "e2e_test_*" are not valid
 */
function isValidWalrusBlobId(blobId: string): boolean {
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
    blobId.startsWith("t-") || // Test identifiers like "t-1763774749896" (timestamp-based)
    blobId.startsWith("api_test_") // API test identifiers like "api_test_1763815300267"
  ) {
    return false;
  }

  // Valid Walrus blob IDs are typically longer and don't contain underscores in this pattern
  // They're usually base64 or hex encoded strings
  // For now, we'll allow any non-test identifier through and let Walrus validate it
  return true;
}

/**
 * Retrieve data from Walrus by CID
 */
export async function retrieveFromWalrus(blobId: string): Promise<string> {
  // Validate blob ID before attempting to fetch
  if (!isValidWalrusBlobId(blobId)) {
    throw new Error(
      `Invalid Walrus blob ID format: ${blobId}. This appears to be a test identifier, not a valid Walrus blob ID.`
    );
  }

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
 * Parse evidence JSON from Walrus and extract all evidence data
 */
export async function getMarketEvidence(
  walrusCid: string
): Promise<any | undefined> {
  try {
    const evidenceJson = await retrieveFromWalrus(walrusCid);
    const evidence = JSON.parse(evidenceJson);
    return evidence;
  } catch (error) {
    console.error("Error fetching evidence from Walrus:", error);
    return undefined;
  }
}
