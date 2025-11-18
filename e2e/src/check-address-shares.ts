/**
 * Check specific addresses for shares in resolved markets
 */

import { SuiClient, getFullnodeUrl, EventId } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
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

// Addresses to check
const addresses = [
  "0x89c2be87d2a3db2ad43f13a5b989868529c43f5d43ddad6ece3089f17df5338a",
  "0x53069e24b2c3198ea646d0864ef32cbbc4f03847099a03c8b6f173611f3da0c0",
  "0x5859ca668b51bb90d3dd37c0f8b8bad26e570c5b47d062df357518058a33cdf7",
  "0x4133a5e08c413dc582cb8c409562d1e1127722f82a68c3f2bf6c0f33a38a78db",
  "0x05bf078aacc8e1cb55247cb2ea865972c38c0be5a657c2806c8576b95bada3d2",
  "0x0186ba12b1ab90cb4f31ad3df86711303d7b623043a86c5644c41c730a321fb3",
  "0x012235648550603cf701000c61a00ee5ee2bf5b0e2a03f79b2652796b581f245",
  "0xbe65847c3a21c828c81be32dfb391e2120b32f7a962899f1c8bbac8d59878cbd",
];

async function getUserShares(marketId: string, address: string, side: boolean): Promise<number> {
  try {
    const functionName = side ? "get_user_yes_shares" : "get_user_no_shares";
    const tx = new Transaction();
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_simple::${functionName}`,
      arguments: [tx.object(marketId), tx.pure.address(address)],
    });

    const result = await suiClient.devInspectTransactionBlock({
      sender: address,
      transactionBlock: await tx.build({ client: suiClient }),
    });

    if (result.results?.[0]?.returnValues?.[0]) {
      const [bytes] = result.results[0].returnValues[0];
      // bytes is a number array, convert to base64 string first
      const base64String = typeof bytes === 'string' ? bytes : Buffer.from(bytes).toString('base64');
      const binaryString = atob(base64String);
      const uint8Array = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        uint8Array[i] = binaryString.charCodeAt(i);
      }
      let shares = 0n;
      for (let i = 0; i < Math.min(8, uint8Array.length); i++) {
        shares += BigInt(uint8Array[i]) << (BigInt(i) * 8n);
      }
      return Number(shares);
    }
  } catch (_error) {
    // Silently fail
  }
  return 0;
}

async function getMarket(marketId: string) {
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
  };
}

async function main() {
  console.log("🔍 Checking addresses for shares in resolved markets...\n");

  // Get all markets
  const markets: string[] = [];
  let cursor: EventId | null | undefined = null;
  let hasMore = true;

  while (hasMore) {
    const result = await suiClient.queryEvents({
      query: {
        MoveEventType: `${PACKAGE_ID}::lmsr_simple::MarketCreated`,
      },
      cursor: cursor ?? undefined,
      limit: 50,
    });

    for (const event of result.data) {
      const parsed = event.parsedJson as { market_id: string };
      markets.push(parsed.market_id);
    }

    cursor = result.nextCursor ?? undefined;
    hasMore = result.hasNextPage;
  }

  console.log(`Found ${markets.length} markets\n`);

  // Check each address
  for (const address of addresses) {
    console.log(`\n👤 Checking address: ${address.substring(0, 16)}...`);
    let totalWinningShares = 0;
    let marketsWithShares: string[] = [];

    for (const marketId of markets) {
      const market = await getMarket(marketId);
      if (!market || !market.isResolved || market.outcome === undefined) {
        continue;
      }

      const winningShares = await getUserShares(marketId, address, market.outcome);
      if (winningShares > 0) {
        totalWinningShares += winningShares;
        marketsWithShares.push(marketId);
        console.log(`   ✅ Market ${marketId.substring(0, 16)}...: ${winningShares} ${market.outcome ? "YES" : "NO"} shares (WINNING)`);
      }
    }

    if (totalWinningShares > 0) {
      console.log(`   💰 TOTAL WINNING SHARES: ${totalWinningShares} (in ${marketsWithShares.length} market(s))`);
    } else {
      console.log(`   ⏭️  No winning shares found`);
    }
  }
}

main().catch(console.error);


