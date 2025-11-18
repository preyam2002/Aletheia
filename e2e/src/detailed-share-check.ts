/**
 * Detailed check: Which markets do addresses have shares in, and are those markets resolved?
 */

import { SuiClient, getFullnodeUrl, EventId } from "@mysten/sui/client";
import dotenv from "dotenv";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });

interface SharePurchase {
  marketId: string;
  buyer: string;
  side: boolean; // true = YES, false = NO
  quantity: number;
  timestamp: string;
}

async function getSharePurchases(): Promise<SharePurchase[]> {
  const purchases: SharePurchase[] = [];
  let cursor: EventId | null | undefined = null;
  let hasMore = true;

  while (hasMore) {
    const result = await suiClient.queryEvents({
      query: {
        MoveEventType: `${PACKAGE_ID}::lmsr_simple::SharesPurchased`,
      },
      cursor: cursor ?? undefined,
      limit: 50,
    });

    for (const event of result.data) {
      const parsed = event.parsedJson as {
        market_id: string;
        buyer: string;
        side: boolean;
        quantity: number;
      };
      purchases.push({
        marketId: parsed.market_id,
        buyer: parsed.buyer,
        side: parsed.side,
        quantity: parsed.quantity,
        timestamp: event.timestampMs || "0",
      });
    }

    cursor = result.nextCursor ?? undefined;
    hasMore = result.hasNextPage;
  }

  return purchases;
}

async function getMarket(marketId: string) {
  try {
    const market = await suiClient.getObject({
      id: marketId,
      options: { showContent: true },
    });

    if (!market.data || market.data.content?.dataType !== "moveObject") {
      return null;
    }

    const fields = market.data.content.fields as Record<string, unknown>;
    return {
      isResolved: fields.is_resolved as boolean,
      outcome: fields.outcome as boolean | undefined,
      statement: fields.statement as string,
      resolveTime: Number(fields.resolve_time || 0),
    };
  } catch (_error) {
    return null;
  }
}

async function main() {
  console.log("🔍 Detailed Share Analysis\n");

  const purchases = await getSharePurchases();
  console.log(`Found ${purchases.length} share purchases\n`);

  // Group by address
  const addressPurchases = new Map<string, SharePurchase[]>();
  for (const purchase of purchases) {
    if (!addressPurchases.has(purchase.buyer)) {
      addressPurchases.set(purchase.buyer, []);
    }
    addressPurchases.get(purchase.buyer)!.push(purchase);
  }

  // Check each address
  for (const [address, addrPurchases] of addressPurchases.entries()) {
    console.log(`\n👤 Address: ${address}`);
    console.log(`   Total purchases: ${addrPurchases.length}`);

    let totalWinningShares = 0;
    let totalLosingShares = 0;
    let unresolvedMarkets = 0;

    // Group by market
    const marketPurchases = new Map<string, SharePurchase[]>();
    for (const purchase of addrPurchases) {
      if (!marketPurchases.has(purchase.marketId)) {
        marketPurchases.set(purchase.marketId, []);
      }
      marketPurchases.get(purchase.marketId)!.push(purchase);
    }

    for (const [marketId, marketPurchasesList] of marketPurchases.entries()) {
      const market = await getMarket(marketId);
      if (!market) continue;

      const totalYes = marketPurchasesList.filter(p => p.side).reduce((sum, p) => sum + p.quantity, 0);
      const totalNo = marketPurchasesList.filter(p => !p.side).reduce((sum, p) => sum + p.quantity, 0);

      if (!market.isResolved) {
        unresolvedMarkets++;
        console.log(`   📊 Market ${marketId.substring(0, 16)}...: ${totalYes} YES, ${totalNo} NO (NOT RESOLVED)`);
      } else if (market.outcome === true) {
        // YES won
        totalWinningShares += totalYes;
        totalLosingShares += totalNo;
        console.log(`   ✅ Market ${marketId.substring(0, 16)}...: ${totalYes} YES (WINNING), ${totalNo} NO (LOSING) - Resolved: YES`);
      } else {
        // NO won
        totalWinningShares += totalNo;
        totalLosingShares += totalYes;
        console.log(`   ✅ Market ${marketId.substring(0, 16)}...: ${totalYes} YES (LOSING), ${totalNo} NO (WINNING) - Resolved: NO`);
      }
    }

    console.log(`   💰 Summary: ${totalWinningShares} winning shares, ${totalLosingShares} losing shares`);
    if (unresolvedMarkets > 0) {
      console.log(`   ⏳ ${unresolvedMarkets} market(s) not yet resolved`);
    }
    if (totalWinningShares > 0) {
      console.log(`   🎉 CAN REDEEM: ${totalWinningShares} shares worth ${totalWinningShares / 1_000_000_000} SUI`);
    }
  }
}

main().catch(console.error);


