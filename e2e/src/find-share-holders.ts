/**
 * Find all addresses that have shares in markets
 * by querying SharesPurchased events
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

interface _SharePurchase {
  marketId: string;
  buyer: string;
  side: boolean; // true = YES, false = NO
  quantity: number;
}

async function findAllShareHolders(): Promise<Map<string, Set<string>>> {
  console.log("🔍 Finding all addresses with shares in markets...\n");

  const addressToMarkets = new Map<string, Set<string>>();
  let cursor: EventId | null | undefined = null;
  let hasMore = true;
  let totalEvents = 0;

  while (hasMore) {
    const result = await suiClient.queryEvents({
      query: {
        MoveEventType: `${PACKAGE_ID}::lmsr_market::SharesPurchased`,
      },
      cursor: cursor ?? undefined,
      limit: 50,
    });

    for (const event of result.data) {
      totalEvents++;
      try {
        const parsed = event.parsedJson as {
          market_id: string;
          buyer: string;
          side: boolean;
          quantity: number;
        };

        if (!addressToMarkets.has(parsed.buyer)) {
          addressToMarkets.set(parsed.buyer, new Set());
        }
        addressToMarkets.get(parsed.buyer)!.add(parsed.market_id);
      } catch (error) {
        console.warn(`Failed to parse event: ${error}`);
      }
    }

    cursor = result.nextCursor ?? undefined;
    hasMore = result.hasNextPage;
  }

  console.log(`Found ${totalEvents} share purchase events`);
  console.log(`Found ${addressToMarkets.size} unique addresses with shares\n`);

  return addressToMarkets;
}

async function main() {
  try {
    const addressToMarkets = await findAllShareHolders();

    console.log("📋 Addresses with shares in markets:\n");
    let index = 1;
    for (const [address, markets] of addressToMarkets.entries()) {
      console.log(`${index}. ${address}`);
      console.log(`   Markets: ${markets.size}`);
      console.log(`   Market IDs: ${Array.from(markets).slice(0, 3).join(", ")}${markets.size > 3 ? "..." : ""}`);
      console.log();
      index++;
    }

    // Output as environment variable format
    console.log("\n💡 To add these addresses to auto-redeem, add to .env:\n");
    let addrIndex = 1;
    for (const address of addressToMarkets.keys()) {
      console.log(`# Address ${addrIndex} (has shares in ${addressToMarkets.get(address)!.size} market(s))`);
      console.log(`SUI_TEST_ADDRESS_${addrIndex}=${address}`);
      console.log();
      addrIndex++;
    }

  } catch (error) {
    console.error("❌ Error:", error);
    process.exit(1);
  }
}

main();


