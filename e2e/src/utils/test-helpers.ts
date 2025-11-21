/**
 * Shared test utilities for E2E tests
 */

import { SuiClient, SuiTransactionBlockResponse } from "@mysten/sui/client";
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
      return events.filter((event: any) => {
        const parsed = event.parsedJson;
        return parsed?.market_id === marketId;
      });
    }
    
    return events;
  } catch (error) {
    console.error(`Error querying events: ${error}`);
    return [];
  }
}

