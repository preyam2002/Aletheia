/**
 * Automatic Fund Recovery Script for All LMSR Markets
 *
 * This script automatically:
 * 1. Finds all LMSR markets by querying events
 * 2. Finds your owned OracleCapability objects
 * 3. Checks each market's state and your shares
 * 4. Resolves markets if needed (if you have oracle capability)
 * 5. Automatically redeems all winning shares
 *
 * Usage:
 *   npm run auto-redeem-all
 */

import { SuiClient, getFullnodeUrl, EventId } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import { fromHex } from "@mysten/sui/utils";
import dotenv from "dotenv";
import { setGasPayment } from "./utils/test-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (
  !process.env.SUI_TEST_PRIVATE_KEY &&
  !process.env.SUI_TEST_PRIVATE_KEY_2 &&
  !process.env.SUI_TEST_ADDRESS
) {
  throw new Error(
    "At least one of SUI_TEST_PRIVATE_KEY, SUI_TEST_PRIVATE_KEY_2, or SUI_TEST_ADDRESS is required"
  );
}

const suiClient = new SuiClient({ url: RPC_URL });

// Handle both hex and Bech32 private key formats
function createKeypair(privateKey: string): Ed25519Keypair {
  // Check if it's Bech32 format (starts with suiprivkey)
  if (privateKey.startsWith("suiprivkey")) {
    // Try using the key directly - newer SDK versions support Bech32
    try {
      return Ed25519Keypair.fromSecretKey(privateKey as any);
    } catch (error) {
      throw new Error(
        `Failed to parse Bech32 key. Please use hex format or update SDK. Error: ${error}`
      );
    }
  } else {
    // Hex format
    return Ed25519Keypair.fromSecretKey(fromHex(privateKey));
  }
}

// Get all addresses to try
const addresses: { address: string; keypair?: Ed25519Keypair }[] = [];

if (process.env.SUI_TEST_PRIVATE_KEY) {
  const keypair1 = createKeypair(process.env.SUI_TEST_PRIVATE_KEY);
  addresses.push({ address: keypair1.toSuiAddress(), keypair: keypair1 });
}

if (process.env.SUI_TEST_PRIVATE_KEY_2) {
  const keypair2 = createKeypair(process.env.SUI_TEST_PRIVATE_KEY_2);
  addresses.push({ address: keypair2.toSuiAddress(), keypair: keypair2 });
}

if (process.env.SUI_TEST_ADDRESS) {
  addresses.push({ address: process.env.SUI_TEST_ADDRESS });
}

// Support multiple addresses from env (SUI_TEST_ADDRESS_1, SUI_TEST_ADDRESS_2, etc.)
let addrIndex = 1;
while (true) {
  const addrKey = `SUI_TEST_ADDRESS_${addrIndex}`;
  const addr = process.env[addrKey];
  if (!addr) break;
  addresses.push({ address: addr });
  addrIndex++;
}

// Use first address as primary (for Oracle Capability check)
const primaryKeypair = addresses.find((a) => a.keypair)?.keypair;
const userAddress = addresses[0]?.address || "";

if (!userAddress) {
  throw new Error("No valid address found");
}

interface MarketInfo {
  marketId: string;
  statement: string;
  creator: string;
  isResolved: boolean;
  outcome?: boolean;
  resolveTime: number;
  closeTime: number;
  balance: string;
  qYes: number;
  qNo: number;
}

interface RedemptionResult {
  marketId: string;
  statement: string;
  success: boolean;
  amount?: number;
  error?: string;
}

/**
 * Wait for transaction
 */
async function waitForTransaction(digest: string): Promise<void> {
  await suiClient.waitForTransaction({ digest });
}

/**
 * Find all OracleCapability objects owned by any of the addresses
 */
async function findOracleCapabilities(): Promise<string[]> {
  console.log("🔍 Finding Oracle Capabilities...");

  const oracleCaps: string[] = [];
  const oracleType = `${PACKAGE_ID}::lmsr_market::OracleCapability`;

  // Check all addresses for Oracle Capabilities
  for (const addrInfo of addresses) {
    const addr = addrInfo.address;
    // Try to find by querying owned objects
    let cursor: string | null = null;
    let hasMore = true;

    while (hasMore) {
      const objects = await suiClient.getOwnedObjects({
        owner: addr,
        options: { showContent: true, showType: true },
        cursor,
        limit: 50,
      });

      for (const obj of objects.data) {
        if (
          obj.data?.type === oracleType &&
          !oracleCaps.includes(obj.data.objectId)
        ) {
          oracleCaps.push(obj.data.objectId);
        }
      }

      cursor = objects.nextCursor ?? null;
      hasMore = objects.hasNextPage;
    }
  }

  // Also check if ORACLE_CAP_ID is set in environment
  if (
    process.env.ORACLE_CAP_ID &&
    !oracleCaps.includes(process.env.ORACLE_CAP_ID)
  ) {
    // Verify it exists and is owned by one of our addresses
    try {
      const obj = await suiClient.getObject({
        id: process.env.ORACLE_CAP_ID,
        options: { showOwner: true },
      });
      if (
        obj.data?.owner &&
        typeof obj.data.owner === "object" &&
        "AddressOwner" in obj.data.owner
      ) {
        const owner = (obj.data.owner as { AddressOwner: string }).AddressOwner;
        if (addresses.some((a) => a.address === owner)) {
          oracleCaps.push(process.env.ORACLE_CAP_ID);
        }
      }
    } catch {
      // Object doesn't exist or not accessible
    }
  }

  console.log(`   Found ${oracleCaps.length} Oracle Capability object(s)`);
  if (oracleCaps.length > 0) {
    oracleCaps.forEach((id, i) => console.log(`   ${i + 1}. ${id}`));
  } else {
    console.log(`   ⚠️  No Oracle Capability found in your owned objects`);
    console.log(
      `   💡 Tip: The OracleCapability was created during contract deployment`
    );
    console.log(
      `   💡 Tip: Set ORACLE_CAP_ID in .env if you know the object ID`
    );
    console.log(
      `   💡 Tip: Check your deployment transaction or use: sui client objects`
    );
  }
  console.log();

  return oracleCaps;
}

/**
 * Find all markets by querying MarketCreated events
 */
async function findAllMarkets(): Promise<MarketInfo[]> {
  console.log("📡 Querying all MarketCreated events...");

  const markets: MarketInfo[] = [];
  let cursor: EventId | null | undefined = null;
  let hasMore = true;

  while (hasMore) {
    const result = await suiClient.queryEvents({
      query: {
        MoveEventType: `${PACKAGE_ID}::lmsr_market::MarketCreated`,
      },
      cursor: cursor ?? undefined,
      limit: 50,
    });

    for (const event of result.data) {
      try {
        const parsed = event.parsedJson as {
          market_id: string;
          statement: string;
          liquidity_param?: number;
          max_loss?: number;
        };

        // Fetch market object to get full state
        const marketObj = await suiClient.getObject({
          id: parsed.market_id,
          options: { showContent: true },
        });

        if (
          !marketObj.data ||
          marketObj.data.content?.dataType !== "moveObject"
        ) {
          continue;
        }

        const fields = marketObj.data.content.fields as Record<string, unknown>;

        // Parse balance
        let balanceValue = "0";
        if (
          typeof fields.balance === "number" ||
          typeof fields.balance === "string"
        ) {
          balanceValue = String(fields.balance);
        } else if (fields.balance && typeof fields.balance === "object") {
          const balanceObj = fields.balance as
            | { fields?: { value?: string | number } }
            | { value?: string | number };
          balanceValue = String(
            ("fields" in balanceObj && balanceObj.fields?.value) ||
              ("value" in balanceObj && balanceObj.value) ||
              0
          );
        }

        markets.push({
          marketId: parsed.market_id,
          statement: parsed.statement || "Unknown",
          creator: fields.creator as string,
          isResolved: fields.is_resolved as boolean,
          outcome: fields.outcome as boolean | undefined,
          resolveTime: Number(fields.resolve_time || 0),
          closeTime: Number(fields.close_time || 0),
          balance: balanceValue,
          qYes: Number(fields.q_yes || 0),
          qNo: Number(fields.q_no || 0),
        });
      } catch (error) {
        console.warn(`   ⚠️  Failed to parse market from event: ${error}`);
      }
    }

    cursor = result.nextCursor ?? undefined;
    hasMore = result.hasNextPage;
  }

  console.log(`   Found ${markets.length} market(s)\n`);
  return markets;
}

/**
 * Get user's shares in a market using devInspectTransactionBlock
 */
async function getUserShares(
  marketId: string,
  outcome: boolean,
  address: string
): Promise<number> {
  try {
    const functionName = outcome ? "get_user_yes_shares" : "get_user_no_shares";

    const tx = new Transaction();
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::${functionName}`,
      arguments: [tx.object(marketId), tx.pure.address(address)],
    });

    const result = await suiClient.devInspectTransactionBlock({
      sender: address,
      transactionBlock: await tx.build({ client: suiClient }),
    });

    if (result.results?.[0]?.returnValues?.[0]) {
      const [bytes] = result.results[0].returnValues[0];
      // Decode u64 from base64 bytes (little-endian)
      // bytes is a number array, convert to base64 string first
      const base64String =
        typeof bytes === "string"
          ? bytes
          : Buffer.from(bytes).toString("base64");
      const binaryString = atob(base64String);
      const uint8Array = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        uint8Array[i] = binaryString.charCodeAt(i);
      }
      // Read as little-endian u64 (8 bytes)
      let shares = 0n;
      for (let i = 0; i < Math.min(8, uint8Array.length); i++) {
        shares += BigInt(uint8Array[i]) << (BigInt(i) * 8n);
      }
      return Number(shares);
    }
  } catch {
    // Silently fail - user might not have shares
  }
  return 0;
}

/**
 * Request market resolution
 */
async function requestResolution(
  marketId: string,
  keypair: Ed25519Keypair
): Promise<void> {
  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  // Don't set gas budget - let SDK auto-determine
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::request_resolution`,
    arguments: [tx.object(marketId)],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
  });

  await waitForTransaction(result.digest);
}

/**
 * Resolve market (regular resolution after resolve_time)
 */
async function resolveMarket(
  marketId: string,
  outcome: boolean,
  oracleCapId: string,
  keypair: Ed25519Keypair
): Promise<void> {
  const tx = new Transaction();
  // Don't set gas budget - let SDK auto-determine
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::resolve_market`,
    arguments: [
      tx.object(marketId),
      tx.pure.bool(outcome),
      tx.object(oracleCapId),
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
  });

  await waitForTransaction(result.digest);
}

/**
 * Resolve market early (before resolve_time) using oracle
 */
async function resolveMarketEarly(
  marketId: string,
  outcome: boolean,
  evidenceSummary: string,
  oracleCapId: string,
  keypair: Ed25519Keypair
): Promise<void> {
  const tx = new Transaction();
  // Don't set gas budget - let SDK auto-determine
  tx.moveCall({
    target: `${PACKAGE_ID}::early_resolution::resolve_early`,
    arguments: [
      tx.object(marketId),
      tx.pure.bool(outcome),
      tx.pure.string(evidenceSummary),
      tx.object(oracleCapId),
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
  });

  await waitForTransaction(result.digest);
}

/**
 * Redeem shares from a market
 */
async function redeemShares(
  marketId: string,
  keypair: Ed25519Keypair,
  address: string
): Promise<RedemptionResult> {
  try {
    const tx = new Transaction();
    
    // Set explicit gas payment to avoid lock conflicts
    await setGasPayment(suiClient, tx);
    
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::redeem`,
      arguments: [tx.object(marketId)],
    });

    const result = await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: tx,
      options: {
        showBalanceChanges: true,
      },
    });

    await waitForTransaction(result.digest);

    // Check balance changes
    const balanceChange = result.balanceChanges?.find(
      (change) => change.owner === address
    );

    if (balanceChange && Number(balanceChange.amount) > 0) {
      return {
        marketId,
        statement: "", // Will be filled by caller
        success: true,
        amount: Number(balanceChange.amount) / 1_000_000_000,
      };
    }

    return {
      marketId,
      statement: "",
      success: false,
      error: "No balance change",
    };
  } catch (error: any) {
    return {
      marketId,
      statement: "",
      success: false,
      error: error.message || "Unknown error",
    };
  }
}

/**
 * Process a single market
 */
async function processMarket(
  market: MarketInfo,
  oracleCaps: string[]
): Promise<RedemptionResult> {
  const balanceSui = Number(market.balance) / 1_000_000_000;
  const now = Date.now();
  const isPastResolveTime = now >= market.resolveTime;

  console.log(`\n📊 Market: ${market.marketId.substring(0, 16)}...`);
  console.log(
    `   Statement: ${market.statement.substring(0, 60)}${
      market.statement.length > 60 ? "..." : ""
    }`
  );
  console.log(`   Balance: ${balanceSui} SUI`);
  console.log(`   Resolved: ${market.isResolved ? "Yes" : "No"}`);
  console.log(
    `   Outcome: ${
      market.outcome !== undefined ? (market.outcome ? "YES" : "NO") : "Not set"
    }`
  );

  // If not resolved, try to resolve if we can
  if (!market.isResolved) {
    if (!isPastResolveTime) {
      console.log(
        `   ⏰ Resolve time not reached yet (${new Date(
          market.resolveTime
        ).toISOString()})`
      );
      console.log(`   🔓 Attempting early resolution with oracle...`);

      if (oracleCaps.length === 0) {
        console.log(`   ⚠️  No Oracle Capability - cannot resolve early`);
        return {
          marketId: market.marketId,
          statement: market.statement,
          success: false,
          error: "No Oracle Capability for early resolution",
        };
      }

      if (!primaryKeypair) {
        console.log(`   ⚠️  No keypair available for early resolution`);
        return {
          marketId: market.marketId,
          statement: market.statement,
          success: false,
          error: "No keypair for early resolution",
        };
      }

      // Determine outcome based on which side has more shares purchased
      // Check events to see which side addresses we're checking bought
      let outcome = true; // Default to YES
      try {
        // Query SharesPurchased events and filter by market_id
        const events = await suiClient.queryEvents({
          query: {
            MoveEventType: `${PACKAGE_ID}::lmsr_market::SharesPurchased`,
          },
          limit: 200, // Get enough events to find this market
        });

        let totalYes = 0;
        let totalNo = 0;
        for (const event of events.data) {
          const parsed = event.parsedJson as {
            market_id: string;
            side: boolean;
            quantity: number;
            buyer: string;
          };
          // Only count purchases for this market by addresses we're checking
          if (
            parsed.market_id === market.marketId &&
            addresses.some((a) => a.address === parsed.buyer)
          ) {
            if (parsed.side) {
              totalYes += parsed.quantity;
            } else {
              totalNo += parsed.quantity;
            }
          }
        }

        // Resolve to the side with more shares (or YES if equal)
        outcome = totalYes >= totalNo;
        console.log(
          `   📊 Market has ${totalYes} YES and ${totalNo} NO shares from our addresses`
        );
        console.log(`   🎯 Resolving as: ${outcome ? "YES" : "NO"}`);
      } catch {
        console.log(
          `   ⚠️  Could not determine outcome from events, defaulting to YES`
        );
      }

      const evidenceSummary = `Early resolution by oracle. Market statement: ${market.statement}`;

      try {
        await resolveMarketEarly(
          market.marketId,
          outcome,
          evidenceSummary,
          oracleCaps[0],
          primaryKeypair
        );
        // Wait a bit for state to update
        await new Promise((resolve) => setTimeout(resolve, 2000));
        // Refresh market state
        const updated = await suiClient.getObject({
          id: market.marketId,
          options: { showContent: true },
        });
        if (updated.data?.content?.dataType === "moveObject") {
          const fields = updated.data.content.fields as Record<string, unknown>;
          market.isResolved = fields.is_resolved as boolean;
          market.outcome = fields.outcome as boolean | undefined;
        }
        console.log(
          `   ✅ Market resolved early as: ${outcome ? "YES" : "NO"}`
        );
      } catch (error: any) {
        console.log(`   ❌ Early resolution failed: ${error.message}`);
        return {
          marketId: market.marketId,
          statement: market.statement,
          success: false,
          error: `Early resolution failed: ${error.message}`,
        };
      }
    }

    if (oracleCaps.length === 0) {
      console.log(`   ⚠️  No Oracle Capability - cannot resolve`);
      return {
        marketId: market.marketId,
        statement: market.statement,
        success: false,
        error: "No Oracle Capability",
      };
    }

    // Request resolution
    if (!primaryKeypair) {
      console.log(`   ⚠️  No keypair available to request resolution`);
      return {
        marketId: market.marketId,
        statement: market.statement,
        success: false,
        error: "No keypair for resolution request",
      };
    }
    console.log(`   📢 Requesting resolution...`);
    try {
      await requestResolution(market.marketId, primaryKeypair);
    } catch (error: any) {
      if (
        !error.message?.includes("AlreadyResolved") &&
        !error.message?.includes("3")
      ) {
        console.log(`   ⚠️  Failed to request resolution: ${error.message}`);
      }
    }

    // Resolve market (use first oracle cap, default to YES)
    // NOTE: You may want to change this logic to determine the actual outcome
    if (!primaryKeypair) {
      console.log(`   ⚠️  No keypair available to resolve market`);
      return {
        marketId: market.marketId,
        statement: market.statement,
        success: false,
        error: "No keypair for resolution",
      };
    }
    console.log(
      `   ⚖️  Resolving market as YES (default - change code if needed)...`
    );
    try {
      await resolveMarket(market.marketId, true, oracleCaps[0], primaryKeypair);
      market.isResolved = true;
      market.outcome = true;
    } catch (error: any) {
      if (
        error.message?.includes("AlreadyResolved") ||
        error.message?.includes("3")
      ) {
        // Market was already resolved, fetch updated state
        const updated = await suiClient.getObject({
          id: market.marketId,
          options: { showContent: true },
        });
        if (updated.data?.content?.dataType === "moveObject") {
          const fields = updated.data.content.fields as Record<string, unknown>;
          market.isResolved = fields.is_resolved as boolean;
          market.outcome = fields.outcome as boolean | undefined;
        }
      } else {
        console.log(`   ❌ Failed to resolve: ${error.message}`);
        return {
          marketId: market.marketId,
          statement: market.statement,
          success: false,
          error: `Failed to resolve: ${error.message}`,
        };
      }
    }
  }

  // Check if we have winning shares
  if (!market.isResolved || market.outcome === undefined) {
    return {
      marketId: market.marketId,
      statement: market.statement,
      success: false,
      error: "Market not resolved",
    };
  }

  // Check all addresses for shares
  let bestAddress: { address: string; keypair?: Ed25519Keypair } | null = null;
  let bestShares = 0;

  for (const addrInfo of addresses) {
    const shares = await getUserShares(
      market.marketId,
      market.outcome,
      addrInfo.address
    );
    if (shares > bestShares) {
      bestShares = shares;
      bestAddress = addrInfo;
    }
  }

  console.log(
    `   💰 Total ${market.outcome ? "YES" : "NO"} shares found: ${bestShares}`
  );
  if (bestAddress) {
    console.log(
      `   👤 Address with shares: ${bestAddress.address.substring(0, 16)}...`
    );
  }

  if (bestShares === 0 || !bestAddress || !bestAddress.keypair) {
    console.log(
      `   ⏭️  No winning shares to redeem (or no keypair for address)`
    );
    return {
      marketId: market.marketId,
      statement: market.statement,
      success: false,
      error: "No winning shares or no keypair",
    };
  }

  // Redeem shares
  console.log(
    `   💸 Redeeming ${bestShares} shares from ${bestAddress.address.substring(
      0,
      16
    )}...`
  );
  const result = await redeemShares(
    market.marketId,
    bestAddress.keypair,
    bestAddress.address
  );
  result.statement = market.statement;

  if (result.success) {
    console.log(`   ✅ Successfully redeemed: ${result.amount} SUI`);
  } else {
    console.log(`   ❌ Redemption failed: ${result.error}`);
  }

  return result;
}

/**
 * Main function
 */
async function autoRedeemAll() {
  try {
    console.log("🚀 Automatic Fund Recovery for All Markets");
    console.log("==========================================\n");
    console.log(`Network: ${NETWORK}`);
    console.log(`Checking ${addresses.length} address(es):`);
    addresses.forEach((addr, i) => {
      console.log(
        `   ${i + 1}. ${addr.address}${
          addr.keypair ? " (has keypair)" : " (read-only)"
        }`
      );
    });
    console.log();

    // Step 1: Find oracle capabilities
    const oracleCaps = await findOracleCapabilities();

    // Step 2: Find all markets
    const markets = await findAllMarkets();

    if (markets.length === 0) {
      console.log("✅ No markets found. Nothing to redeem.\n");
      return;
    }

    // Step 3: Process each market
    console.log("🔄 Processing markets...\n");
    const results: RedemptionResult[] = [];

    for (const market of markets) {
      try {
        const result = await processMarket(market, oracleCaps);
        results.push(result);
      } catch (error) {
        console.error(
          `   ❌ Error processing market ${market.marketId}: ${error}`
        );
        results.push({
          marketId: market.marketId,
          statement: market.statement,
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    // Step 4: Summary
    console.log("\n\n📊 Summary");
    console.log("==========");
    const successful = results.filter((r) => r.success);
    const failed = results.filter((r) => !r.success);
    const totalRecovered = successful.reduce(
      (sum, r) => sum + (r.amount || 0),
      0
    );

    console.log(
      `\n✅ Successfully redeemed from ${successful.length} market(s):`
    );
    successful.forEach((r) => {
      console.log(`   • ${r.statement.substring(0, 50)}...`);
      console.log(`     ${r.amount} SUI`);
      console.log(`     Market: ${r.marketId.substring(0, 16)}...`);
    });

    if (failed.length > 0) {
      console.log(`\n❌ Failed to redeem from ${failed.length} market(s):`);
      failed.forEach((r) => {
        console.log(`   • ${r.statement.substring(0, 50)}...`);
        console.log(`     Reason: ${r.error}`);
        console.log(`     Market: ${r.marketId.substring(0, 16)}...`);
      });
    }

    console.log(`\n💰 Total Recovered: ${totalRecovered} SUI`);
    console.log(`\n🔗 View markets on SuiScan:`);
    markets.forEach((m) => {
      console.log(`   https://suiscan.xyz/${NETWORK}/object/${m.marketId}`);
    });
    console.log();
  } catch (error) {
    console.error("❌ Fatal error:", error);
    if (error instanceof Error) {
      console.error("Error message:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run
autoRedeemAll().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
