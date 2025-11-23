/**
 * Shared test utilities for E2E tests
 */

import {
  SuiClient,
  SuiTransactionBlockResponse,
  SuiEvent,
} from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

/**
 * Wait for transaction to be confirmed
 */
export async function waitForTransaction(
  client: SuiClient,
  digest: string
): Promise<void> {
  await client.waitForTransaction({ digest });
}

/**
 * Get SUI balance for an address
 */
export async function getBalance(
  client: SuiClient,
  address: string
): Promise<bigint> {
  const coins = await client.getCoins({
    owner: address,
    coinType: "0x2::sui::SUI",
  });
  return coins.data.reduce((sum, coin) => sum + BigInt(coin.balance || 0), 0n);
}

/**
 * Get market object by ID
 */
export async function getMarket(client: SuiClient, marketId: string) {
  const market = await client.getObject({
    id: marketId,
    options: { showContent: true, showType: true },
  });
  return market;
}

/**
 * Extract market ID from transaction result
 */
export function extractMarketId(result: SuiTransactionBlockResponse): string {
  const createdObjects =
    result.objectChanges?.filter(
      (change) =>
        change.type === "created" && change.objectType.includes("Market")
    ) || [];

  if (createdObjects.length > 0 && "objectId" in createdObjects[0]) {
    return createdObjects[0].objectId;
  }

  // Fallback to effects
  const effectsCreated = result.effects?.created || [];
  const marketObject = effectsCreated.find(
    (obj) =>
      obj.reference?.objectId &&
      typeof obj.owner === "object" &&
      obj.owner !== null &&
      "Shared" in obj.owner
  );
  return marketObject?.reference?.objectId || "";
}

/**
 * Create a test keypair from seed
 */
export function createTestKeypair(seed: number): Ed25519Keypair {
  const seedBytes = new Uint8Array(32);
  seedBytes[0] = seed;
  return Ed25519Keypair.fromSecretKey(seedBytes);
}

/**
 * Split coin for payment
 */
export function splitPaymentCoin(tx: Transaction, amount: bigint) {
  return tx.splitCoins(tx.gas, [tx.pure.u64(amount)]);
}

/**
 * Query events directly from the chain to verify they were emitted
 */
export async function queryEventsFromChain(
  client: SuiClient,
  eventType: string,
  marketId?: string,
  limit: number = 100
): Promise<unknown[]> {
  try {
    const result = await client.queryEvents({
      query: {
        MoveEventType: eventType,
      },
      limit,
      order: "descending",
    });

    const events = result.data;

    // If marketId is provided, filter by market_id
    if (marketId) {
      return events.filter((event: SuiEvent) => {
        const parsed = event.parsedJson as { market_id?: string } | undefined;
        return parsed?.market_id === marketId;
      });
    }

    return events;
  } catch (error) {
    console.error(`Error querying events: ${error}`);
    return [];
  }
}

/**
 * Set explicit gas payment on a transaction to avoid lock conflicts
 * Fetches the current version of the gas coin and sets it on the transaction
 */
export async function setGasPayment(
  client: SuiClient,
  tx: Transaction,
  gasCoinId: string = "0x950e6cfbe27c00b3dcbf2563f660183198fb1f15acea8c39693da5721b9080e4"
): Promise<void> {
  try {
    const gasCoin = await client.getObject({
      id: gasCoinId,
    });

    if (gasCoin.data) {
      tx.setGasPayment([
        {
          objectId: gasCoinId,
          version: gasCoin.data.version,
          digest: gasCoin.data.digest,
        },
      ]);
      console.log(
        `💰 Using gas coin ${gasCoinId.slice(0, 8)}... (version: ${
          gasCoin.data.version
        })`
      );
    } else {
      console.warn(
        `⚠️ Gas coin ${gasCoinId.slice(
          0,
          8
        )}... not found, using default gas selection`
      );
    }
  } catch (error) {
    console.warn(
      `⚠️ Failed to set gas payment: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    // Continue without explicit gas payment - will use default
  }
}

/**
 * Retry a function with exponential backoff for network errors
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: {
    maxRetries?: number;
    initialDelay?: number;
    maxDelay?: number;
    retryableErrors?: (error: unknown) => boolean;
  } = {}
): Promise<T> {
  const {
    maxRetries = 5,
    initialDelay = 1000,
    maxDelay = 30000,
    retryableErrors = (error: unknown) => {
      if (error instanceof Error) {
        const message = error.message.toLowerCase();
        return (
          message.includes("504") ||
          message.includes("timeout") ||
          message.includes("gateway") ||
          message.includes("503") ||
          message.includes("502") ||
          message.includes("network")
        );
      }
      return false;
    },
  } = options;

  let lastError: unknown;
  let delay = initialDelay;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      if (attempt === maxRetries || !retryableErrors(error)) {
        throw error;
      }

      const errorMessage =
        error instanceof Error ? error.message : String(error);
      console.log(
        `   ⚠️  Retry attempt ${
          attempt + 1
        }/${maxRetries} after ${delay}ms: ${errorMessage.substring(0, 100)}`
      );

      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, maxDelay);
    }
  }

  throw lastError;
}
