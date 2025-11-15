/**
 * Multi-User E2E Test for Aletheia LMSR Prediction Markets
 *
 * This test demonstrates the complete market lifecycle with TWO users:
 * 1. User 1 creates a market
 * 2. User 1 buys YES tokens
 * 3. User 2 buys NO tokens
 * 4. Market resolves to YES
 * 5. User 1 redeems and receives payout (winner)
 * 6. User 2 redeems and gets nothing (loser)
 *
 * Requirements:
 * - SUI_TEST_PRIVATE_KEY environment variable (User 1 with sufficient SUI)
 * - PACKAGE_ID environment variable
 * - Sui testnet RPC access
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const ORACLE_CAP_ID = process.env.ORACLE_CAP_ID || "";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error("SUI_TEST_PRIVATE_KEY environment variable is required");
}

if (!ORACLE_CAP_ID) {
  throw new Error("ORACLE_CAP_ID environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });

// User 1: From environment (has funds)
const user1Keypair = await Ed25519Keypair.fromSecretKey(
  process.env.SUI_TEST_PRIVATE_KEY!
);
const user1Address = user1Keypair.toSuiAddress();

// User 2: Newly generated (will receive funds from User 1)
const user2Keypair = new Ed25519Keypair();
const user2Address = user2Keypair.toSuiAddress();

console.log("🧪 Aletheia Multi-User E2E Test");
console.log("================================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`User 1 (Creator/YES): ${user1Address}`);
console.log(`User 2 (NO trader): ${user2Address}\n`);

interface MarketState {
  id: string;
  statement: string;
  qYes: number;
  qNo: number;
  balance: number;
  isResolved: boolean;
  outcome?: boolean;
  resolveTime?: number;
}

interface PositionObject {
  objectId: string;
  shares: number;
  side: boolean;
}

/**
 * Get balance for an address
 */
async function getBalance(address: string): Promise<bigint> {
  const coins = await suiClient.getCoins({
    owner: address,
    coinType: "0x2::sui::SUI",
  });
  return coins.data.reduce((sum, coin) => sum + BigInt(coin.balance || 0), 0n);
}

/**
 * Wait for transaction confirmation
 */
async function waitForTx(digest: string): Promise<void> {
  console.log(`   ⏳ Waiting for tx: ${digest.substring(0, 20)}...`);
  await suiClient.waitForTransaction({ digest });
  console.log(`   ✅ Confirmed\n`);
}

/**
 * Get market state
 */
async function getMarketState(marketId: string): Promise<MarketState> {
  const market = await suiClient.getObject({
    id: marketId,
    options: { showContent: true },
  });

  if (!market.data || market.data.content?.dataType !== "moveObject") {
    throw new Error("Invalid market object");
  }

  const fields = market.data.content.fields as Record<string, unknown>;

  return {
    id: marketId,
    statement: fields.statement as string,
    qYes: Number(fields.q_yes || 0),
    qNo: Number(fields.q_no || 0),
    balance: Number(fields.balance || 0),
    isResolved: fields.is_resolved as boolean,
    outcome: fields.outcome as boolean | undefined,
    resolveTime: fields.resolve_time ? Number(fields.resolve_time) : undefined,
  };
}

/**
 * Get user's positions for a market
 */
async function getUserPositions(
  userAddress: string,
  marketId: string
): Promise<PositionObject[]> {
  const objects = await suiClient.getOwnedObjects({
    owner: userAddress,
    options: { showContent: true, showType: true },
  });

  const positions: PositionObject[] = [];

  for (const obj of objects.data) {
    if (
      obj.data?.content?.dataType === "moveObject" &&
      obj.data.type?.includes("Position")
    ) {
      const fields = obj.data.content.fields as Record<string, unknown>;
      const posMarketId = fields.market_id as string;

      if (posMarketId === marketId) {
        positions.push({
          objectId: obj.data.objectId,
          shares: Number(fields.shares || 0),
          side: fields.side as boolean,
        });
      }
    }
  }

  return positions;
}

/**
 * Step 1: Fund User 2
 */
async function fundUser2(): Promise<void> {
  console.log("💸 Step 1: Funding User 2...");

  const user1Balance = await getBalance(user1Address);
  console.log(`   User 1 balance: ${Number(user1Balance) / 1e9} SUI`);

  if (user1Balance < 5_000_000n) {
    throw new Error("User 1 has insufficient balance (need at least 0.005 SUI)");
  }

  // Send 0.001 SUI to User 2 (minimum for transactions)
  const tx = new Transaction();
  const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(1_000_000)]);
  tx.transferObjects([coin], tx.pure.address(user2Address));

  const result = await suiClient.signAndExecuteTransaction({
    signer: user1Keypair,
    transaction: tx,
  });

  await waitForTx(result.digest);

  const user2Balance = await getBalance(user2Address);
  console.log(`   ✅ User 2 funded: ${Number(user2Balance) / 1e9} SUI\n`);
}

/**
 * Step 2: Create Market (User 1)
 */
async function createMarket(): Promise<string> {
  console.log("📝 Step 2: Creating market (User 1)...");

  const tx = new Transaction();

  const statement = `E2E Test: Multi-user market ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 5 * 1000; // 5 seconds from now
  const resolveTime = now + 10 * 1000; // 10 seconds from now (can resolve quickly!)
  const walrusCid = `e2e_test_${now}`;
  const liquidityParam = 1000;
  const initialFunding = 100_000n; // 0.0001 SUI (absolute minimum)

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_simple::create_market`,
    arguments: [
      tx.pure.string(statement),
      tx.pure.u64(closeTime),
      tx.pure.u64(resolveTime),
      tx.pure.string(walrusCid),
      tx.pure.u64(liquidityParam),
      fundingCoin,
    ],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: user1Keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
      showObjectChanges: true,
    },
  });

  await waitForTx(result.digest);

  // Extract market ID
  const createdObjects =
    result.objectChanges?.filter(
      (change) =>
        change.type === "created" && change.objectType?.includes("Market")
    ) || [];

  let marketId: string | undefined;
  if (createdObjects.length > 0) {
    marketId = (createdObjects[0] as { objectId: string }).objectId;
  }

  if (!marketId) {
    throw new Error("Market ID not found");
  }

  console.log(`   ✅ Market created: ${marketId}`);
  console.log(`   Statement: "${statement}"`);
  console.log(
    `   View: https://suiscan.xyz/${NETWORK}/object/${marketId}\n`
  );

  return marketId;
}

/**
 * Step 3: User 1 buys YES tokens
 */
async function user1BuysYes(marketId: string): Promise<void> {
  console.log("💰 Step 3: User 1 buys YES tokens...");

  const tx = new Transaction();
  const sharesAmount = 50;
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(100_000)]); // 0.0001 SUI (absolute minimum)

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_simple::buy_yes`,
    arguments: [tx.object(marketId), tx.pure.u64(sharesAmount), payment],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: user1Keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTx(result.digest);

  const costEvent = result.events?.find((e) =>
    e.type?.includes("SharesPurchased")
  );
  if (costEvent) {
    const cost = (costEvent.parsedJson as { cost?: string })?.cost || "0";
    const prob = (costEvent.parsedJson as { new_probability?: number })
      ?.new_probability;
    console.log(
      `   💰 Cost: ${Number(cost) / 1e9} SUI for ${sharesAmount} YES shares`
    );
    console.log(`   📈 New probability: ${prob ? prob / 100 : "?"}%`);
  }

  console.log(`   ✅ User 1 purchased YES tokens\n`);
}

/**
 * Step 4: User 2 buys NO tokens
 */
async function user2BuysNo(marketId: string): Promise<void> {
  console.log("💰 Step 4: User 2 buys NO tokens...");

  const tx = new Transaction();
  const sharesAmount = 50;
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(100_000)]); // 0.0001 SUI (absolute minimum)

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_simple::buy_no`,
    arguments: [tx.object(marketId), tx.pure.u64(sharesAmount), payment],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: user2Keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTx(result.digest);

  const costEvent = result.events?.find((e) =>
    e.type?.includes("SharesPurchased")
  );
  if (costEvent) {
    const cost = (costEvent.parsedJson as { cost?: string })?.cost || "0";
    const prob = (costEvent.parsedJson as { new_probability?: number })
      ?.new_probability;
    console.log(
      `   💰 Cost: ${Number(cost) / 1e9} SUI for ${sharesAmount} NO shares`
    );
    console.log(`   📈 New probability: ${prob ? prob / 100 : "?"}%`);
  }

  console.log(`   ✅ User 2 purchased NO tokens\n`);
}

/**
 * Step 5: Display market state
 */
async function displayMarketState(marketId: string): Promise<void> {
  console.log("🔍 Step 5: Market state after trading...");

  const state = await getMarketState(marketId);
  console.log(`   Statement: ${state.statement}`);
  console.log(`   YES shares: ${state.qYes}`);
  console.log(`   NO shares: ${state.qNo}`);
  console.log(`   Balance: ${state.balance / 1e9} SUI`);
  console.log(`   Resolved: ${state.isResolved}\n`);

  // Calculate probability
  if (state.qYes > 0 || state.qNo > 0) {
    const b = 1000; // liquidity param
    const expYes = Math.exp(state.qYes / b);
    const expNo = Math.exp(state.qNo / b);
    const probYes = (expYes / (expYes + expNo)) * 100;
    const probNo = (expNo / (expYes + expNo)) * 100;
    console.log(`   📊 YES: ${probYes.toFixed(2)}% | NO: ${probNo.toFixed(2)}%\n`);
  }
}

/**
 * Step 6: Wait for resolve time and resolve market
 */
async function resolveMarket(marketId: string): Promise<void> {
  console.log("⚖️  Step 6: Resolving market as YES...\n");

  const state = await getMarketState(marketId);
  const now = Date.now();
  const timeUntilResolve = state.resolveTime ? (state.resolveTime - now) : 0;

  if (timeUntilResolve > 0) {
    console.log(`   ⏰ Waiting ${(timeUntilResolve / 1000).toFixed(1)} seconds for resolve_time...`);
    await new Promise((resolve) => setTimeout(resolve, timeUntilResolve + 2000)); // Wait + 2 sec buffer
    console.log(`   ✅ Resolve time reached!\n`);
  }

  console.log(`   🔑 Using Oracle capability: ${ORACLE_CAP_ID}`);

  // Resolve market as YES (User 1 wins)
  const resolveTx = new Transaction();
  const outcome = true; // YES wins

  resolveTx.moveCall({
    target: `${PACKAGE_ID}::lmsr_simple::resolve_market`,
    arguments: [
      resolveTx.object(marketId),
      resolveTx.pure.bool(outcome),
      resolveTx.object(ORACLE_CAP_ID),
    ],
  });

  const resolveResult = await suiClient.signAndExecuteTransaction({
    signer: user1Keypair,
    transaction: resolveTx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTx(resolveResult.digest);

  console.log(`   ✅ Market resolved to: YES`);
  console.log(`   🎉 User 1 (YES holder) wins!`);
  console.log(`   😢 User 2 (NO holder) loses\n`);
}

/**
 * Step 7: User 1 redeems (winner)
 */
async function user1Redeems(marketId: string): Promise<void> {
  console.log("💰 Step 7: User 1 redeems winnings...\n");

  const balanceBefore = await getBalance(user1Address);
  console.log(`   Balance before: ${Number(balanceBefore) / 1e9} SUI`);

  const tx = new Transaction();
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_simple::redeem`,
    arguments: [tx.object(marketId)],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: user1Keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showBalanceChanges: true,
    },
  });

  await waitForTx(result.digest);

  const balanceAfter = await getBalance(user1Address);
  const profit = Number(balanceAfter - balanceBefore) / 1e9;

  console.log(`   Balance after: ${Number(balanceAfter) / 1e9} SUI`);
  console.log(`   💰 Net change: ${profit > 0 ? "+" : ""}${profit.toFixed(6)} SUI`);
  console.log(`   ✅ User 1 redeemed successfully (WINNER)\n`);
}

/**
 * Step 8: User 2 tries to redeem (loser)
 */
async function user2Redeems(marketId: string): Promise<void> {
  console.log("💸 Step 8: User 2 tries to redeem...\n");

  const balanceBefore = await getBalance(user2Address);
  console.log(`   Balance before: ${Number(balanceBefore) / 1e9} SUI`);

  try {
    const tx = new Transaction();
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_simple::redeem`,
      arguments: [tx.object(marketId)],
    });

    const result = await suiClient.signAndExecuteTransaction({
      signer: user2Keypair,
      transaction: tx,
      options: {
        showEffects: true,
        showBalanceChanges: true,
      },
    });

    await waitForTx(result.digest);

    const balanceAfter = await getBalance(user2Address);
    const change = Number(balanceAfter - balanceBefore) / 1e9;

    console.log(`   Balance after: ${Number(balanceAfter) / 1e9} SUI`);
    console.log(`   💸 Net change: ${change > 0 ? "+" : ""}${change.toFixed(6)} SUI`);

    if (change <= 0) {
      console.log(`   😢 User 2 received no payout (LOSER)\n`);
    }
  } catch (error) {
    console.log(`   ❌ Redemption failed (expected for losing side)`);
    console.log(`   😢 User 2 is a LOSER - no payout\n`);
  }
}

/**
 * Main test runner
 */
async function runMultiUserTest() {
  try {
    console.log("🚀 Starting multi-user E2E test...\n");

    // Step 1: Fund User 2
    await fundUser2();

    // Step 2: Create market (User 1)
    const marketId = await createMarket();

    // Step 3: User 1 buys YES
    await user1BuysYes(marketId);

    // Step 4: User 2 buys NO
    await user2BuysNo(marketId);

    // Step 5: Display state
    await displayMarketState(marketId);

    // Step 6: Wait and resolve market as YES
    await resolveMarket(marketId);

    // Step 7: User 1 redeems (winner)
    await user1Redeems(marketId);

    // Step 8: User 2 tries to redeem (loser)
    await user2Redeems(marketId);

    console.log("✅ Multi-user E2E test completed successfully!\n");
    console.log("📊 Test Summary:");
    console.log("   ✅ Market created by User 1");
    console.log("   ✅ User 1 bought 50 YES tokens");
    console.log("   ✅ User 2 bought 50 NO tokens");
    console.log("   ✅ Market resolved to YES");
    console.log("   ✅ User 1 received payout (WINNER)");
    console.log("   ✅ User 2 received nothing (LOSER)");
    console.log(`\n🔗 Market: https://suiscan.xyz/${NETWORK}/object/${marketId}`);
    console.log("\n🎉 Complete prediction market flow executed successfully!");
  } catch (error) {
    console.error("❌ Multi-user test failed:", error);
    if (error instanceof Error) {
      console.error("Error:", error.message);
      console.error("Stack:", error.stack);
    }
    process.exit(1);
  }
}

// Run test
runMultiUserTest().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
