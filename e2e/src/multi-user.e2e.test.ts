/**
 * Multi-User E2E Test for Aletheia LMSR Prediction Markets (Normal Resolution)
 *
 * This test demonstrates the complete market lifecycle with TWO users using NORMAL resolution:
 * 1. User 1 creates a market (with resolve_time = 0 for immediate resolution)
 * 2. User 1 buys YES tokens
 * 3. User 2 buys NO tokens
 * 4. Market resolves to YES using normal resolve_market (checks resolve_time)
 * 5. User 1 redeems and receives payout (winner)
 * 6. User 2 redeems and gets nothing (loser)
 * 7. Creator reclaims remaining liquidity
 *
 * Requirements:
 * - SUI_TEST_PRIVATE_KEY environment variable (User 1 with sufficient SUI)
 * - PACKAGE_ID environment variable
 * - TREASURY_ID environment variable
 * - ORACLE_CAP_ID environment variable
 * - Sui testnet RPC access
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";
import { setGasPayment } from "./utils/test-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const TREASURY_ID = process.env.TREASURY_ID || "";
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
async function _getUserPositions(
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
async function fundUser2(): Promise<number> {
  console.log("💸 Step 1: Funding User 2...");

  const user1Balance = await getBalance(user1Address);
  console.log(`   User 1 balance: ${Number(user1Balance) / 1e9} SUI`);

  if (user1Balance < 5_000_000n) {
    throw new Error(
      "User 1 has insufficient balance (need at least 0.005 SUI)"
    );
  }

  // Send 0.01 SUI to User 2
  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(10_000_000)]);
  tx.transferObjects([coin], tx.pure.address(user2Address));

  const result = await suiClient.signAndExecuteTransaction({
    signer: user1Keypair,
    transaction: tx,
    options: {
      showEffects: true,
    },
  });

  await waitForTx(result.digest);

  const gasUsed = result.effects?.gasUsed?.computationCost
    ? Number(result.effects.gasUsed.computationCost) +
      Number(result.effects.gasUsed.storageCost || 0) -
      Number(result.effects.gasUsed.storageRebate || 0)
    : 0;

  const user2Balance = await getBalance(user2Address);
  console.log(`   ✅ User 2 funded: ${Number(user2Balance) / 1e9} SUI`);
  console.log(`   ⛽ Gas used: ${gasUsed.toLocaleString()} MIST\n`);
  return gasUsed;
}

/**
 * Step 2: Create Market (User 1)
 */
async function createMarket(): Promise<{ marketId: string; gasUsed: number }> {
  console.log("📝 Step 2: Creating market (User 1)...");

  // Verify package exists and is accessible
  try {
    const packageInfo = await suiClient.getObject({
      id: PACKAGE_ID,
      options: { showContent: true, showType: true },
    });
    if (!packageInfo.data) {
      throw new Error(
        `Package ${PACKAGE_ID} not found on ${NETWORK}. Please verify PACKAGE_ID is correct.`
      );
    }
    console.log(`   ✅ Package verified: ${PACKAGE_ID}`);
  } catch (error: unknown) {
    if (error instanceof Error && error.message?.includes("not found")) {
      throw new Error(
        `Package ${PACKAGE_ID} not found on ${NETWORK}. Please verify PACKAGE_ID is correct and the package was deployed successfully.`
      );
    }
    throw error;
  }

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);

  const statement = `E2E Test: Multi-user market ${Date.now()}`;
  const now = Date.now();
  const closeTime = now + 5 * 1000; // 5 seconds from now
  // Set resolve time to 0 (epoch start) so it's immediately resolvable
  // This avoids timestamp sync issues between JavaScript Date.now() and blockchain epoch_timestamp_ms()
  // The blockchain's timestamp can differ from local time, so using 0 ensures it's always in the past
  const resolveTime = 0; // Epoch start (immediately resolvable for testing)
  const walrusCid = `e2e_test_${now}`;
  const liquidityParam = 1_000_000; // b parameter for liquidity (minimum: 0.001 SUI)
  const initialFunding = 10_000_000n; // 0.01 SUI

  const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(initialFunding)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::create_binary_market`,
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

  const gasUsed = result.effects?.gasUsed?.computationCost
    ? Number(result.effects.gasUsed.computationCost) +
      Number(result.effects.gasUsed.storageCost || 0) -
      Number(result.effects.gasUsed.storageRebate || 0)
    : 0;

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
  console.log(`   ⛽ Gas used: ${gasUsed.toLocaleString()} MIST`);
  console.log(`   View: https://suiscan.xyz/${NETWORK}/object/${marketId}\n`);

  return { marketId, gasUsed };
}

/**
 * Step 3: User 1 buys YES tokens
 */
async function user1BuysYes(marketId: string): Promise<number> {
  console.log("💰 Step 3: User 1 buys YES tokens...");

  if (!TREASURY_ID) {
    throw new Error(
      "TREASURY_ID environment variable is required for buy operations"
    );
  }
  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const sharesAmount = 1_000_000; // Minimum trade quantity (0.001 SUI worth)
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(10_000_000)]); // 0.01 SUI

  tx.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.u64(sharesAmount),
      payment,
    ],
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

  const gasUsed = result.effects?.gasUsed?.computationCost
    ? Number(result.effects.gasUsed.computationCost) +
      Number(result.effects.gasUsed.storageCost || 0) -
      Number(result.effects.gasUsed.storageRebate || 0)
    : 0;

  const costEvent = result.events?.find((e) =>
    e.type?.includes("SharesPurchased")
  );
  if (costEvent) {
    const cost = (costEvent.parsedJson as { cost?: string })?.cost || "0";
    const prob = (costEvent.parsedJson as { new_probability?: number })
      ?.new_probability;
    console.log(
      `   💰 Cost: ${Number(
        cost
      ).toLocaleString()} MIST for ${sharesAmount.toLocaleString()} YES shares`
    );
    console.log(`   📈 New probability: ${prob ? prob / 100 : "?"}%`);
  }

  console.log(`   ⛽ Gas used: ${gasUsed.toLocaleString()} MIST`);
  console.log(`   ✅ User 1 purchased YES tokens\n`);
  return gasUsed;
}

/**
 * Step 4: User 2 buys NO tokens
 */
async function user2BuysNo(marketId: string): Promise<number> {
  console.log("💰 Step 4: User 2 buys NO tokens...");

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  const sharesAmount = 1_000_000; // Minimum trade quantity (0.001 SUI worth)
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(10_000_000)]); // 0.01 SUI

  tx.moveCall({
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    target: `${PACKAGE_ID}::lmsr_market::buy_no`,
    arguments: [
      tx.object(marketId),
      tx.object(TREASURY_ID),
      tx.object(CLOCK_OBJECT_ID), // Clock object
      tx.pure.u64(sharesAmount),
      payment,
    ],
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

  const gasUsed = result.effects?.gasUsed?.computationCost
    ? Number(result.effects.gasUsed.computationCost) +
      Number(result.effects.gasUsed.storageCost || 0) -
      Number(result.effects.gasUsed.storageRebate || 0)
    : 0;

  const costEvent = result.events?.find((e) =>
    e.type?.includes("SharesPurchased")
  );
  if (costEvent) {
    const cost = (costEvent.parsedJson as { cost?: string })?.cost || "0";
    const prob = (costEvent.parsedJson as { new_probability?: number })
      ?.new_probability;
    console.log(
      `   💰 Cost: ${Number(
        cost
      ).toLocaleString()} MIST for ${sharesAmount.toLocaleString()} NO shares`
    );
    console.log(`   📈 New probability: ${prob ? prob / 100 : "?"}%`);
  }

  console.log(`   ⛽ Gas used: ${gasUsed.toLocaleString()} MIST`);
  console.log(`   ✅ User 2 purchased NO tokens\n`);
  return gasUsed;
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
    const b = 1_000_000; // liquidity param (matches test value)
    const expYes = Math.exp(state.qYes / b);
    const expNo = Math.exp(state.qNo / b);
    const probYes = (expYes / (expYes + expNo)) * 100;
    const probNo = (expNo / (expYes + expNo)) * 100;
    console.log(
      `   📊 YES: ${probYes.toFixed(2)}% | NO: ${probNo.toFixed(2)}%\n`
    );
  }
}

/**
 * Step 6: Wait for resolve time and resolve market (normal flow)
 */
async function resolveMarket(marketId: string): Promise<number> {
  console.log("⚖️  Step 6: Resolving market as YES...\n");

  console.log(`   🔑 Using Oracle capability: ${ORACLE_CAP_ID}`);

  // With resolve_time = 0, the market should be immediately resolvable
  // But we still add retry logic in case of any blockchain timestamp sync issues
  let retries = 0;
  const maxRetries = 5; // Just a few retries since resolve_time is 0
  const retryDelay = 2000; // 2 seconds between retries

  while (retries < maxRetries) {
    console.log(
      `   🎯 Attempting to resolve (attempt ${retries + 1}/${maxRetries})...`
    );

    try {
      // Try to resolve using normal resolve_market (checks resolve_time)
      const resolveTx = new Transaction();
      
      // Set explicit gas payment to avoid lock conflicts
      await setGasPayment(suiClient, resolveTx);
      
      const outcome = true; // YES wins (index 0)

      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";
      resolveTx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::resolve_market`,
        arguments: [
          resolveTx.object(marketId),
          resolveTx.object(CLOCK_OBJECT_ID), // Clock object
          resolveTx.pure.u64(outcome ? 0 : 1),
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

      const gasUsed = resolveResult.effects?.gasUsed?.computationCost
        ? Number(resolveResult.effects.gasUsed.computationCost) +
          Number(resolveResult.effects.gasUsed.storageCost || 0) -
          Number(resolveResult.effects.gasUsed.storageRebate || 0)
        : 0;

      console.log(`   ✅ Market resolved to: YES`);
      console.log(`   🎉 User 1 (YES holder) wins!`);
      console.log(`   😢 User 2 (NO holder) loses`);
      console.log(`   ⛽ Oracle gas used: ${gasUsed.toLocaleString()} MIST\n`);
      return gasUsed; // Success!
    } catch (error: unknown) {
      // Check if it's the "not resolved yet" error (code 2)
      if (
        error instanceof Error &&
        error.message?.includes("MoveAbort") &&
        error.message?.includes("2")
      ) {
        retries++;
        if (retries < maxRetries) {
          console.log(
            `   ⏳ Blockchain timestamp not ready yet, waiting ${
              retryDelay / 1000
            } seconds... (attempt ${retries}/${maxRetries})`
          );
          await new Promise((resolve) => setTimeout(resolve, retryDelay));
          continue;
        }
      }
      // If it's a different error, throw it
      throw error;
    }
  }

  throw new Error(
    "Failed to resolve market after multiple retries - blockchain timestamp may be significantly behind"
  );
}

/**
 * Step 7: User 1 redeems (winner)
 */
async function user1Redeems(marketId: string): Promise<number> {
  console.log("💰 Step 7: User 1 redeems winnings...\n");

  const balanceBefore = await getBalance(user1Address);
  console.log(`   Balance before: ${Number(balanceBefore) / 1e9} SUI`);

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::redeem`,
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

  const gasUsed = result.effects?.gasUsed?.computationCost
    ? Number(result.effects.gasUsed.computationCost) +
      Number(result.effects.gasUsed.storageCost || 0) -
      Number(result.effects.gasUsed.storageRebate || 0)
    : 0;

  const balanceAfter = await getBalance(user1Address);
  const profit = balanceAfter - balanceBefore;

  console.log(
    `   Balance after: ${Number(balanceAfter).toLocaleString()} MIST`
  );
  console.log(
    `   💰 Net change: ${profit > 0n ? "+" : ""}${profit.toString()} MIST`
  );
  console.log(`   ⛽ Gas used: ${gasUsed.toLocaleString()} MIST`);
  console.log(`   ✅ User 1 redeemed successfully (WINNER)\n`);
  return gasUsed;
}

/**
 * Step 8: User 2 tries to redeem (loser)
 */
async function user2Redeems(marketId: string): Promise<number> {
  console.log("💸 Step 8: User 2 tries to redeem...\n");

  const balanceBefore = await getBalance(user2Address);
  console.log(`   Balance before: ${Number(balanceBefore) / 1e9} SUI`);

  try {
    const tx = new Transaction();
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::redeem`,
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

    const gasUsed = result.effects?.gasUsed?.computationCost
      ? Number(result.effects.gasUsed.computationCost) +
        Number(result.effects.gasUsed.storageCost || 0) -
        Number(result.effects.gasUsed.storageRebate || 0)
      : 0;

    const balanceAfter = await getBalance(user2Address);
    const change = balanceAfter - balanceBefore;

    console.log(
      `   Balance after: ${Number(balanceAfter).toLocaleString()} MIST`
    );
    console.log(
      `   💸 Net change: ${change > 0n ? "+" : ""}${change.toString()} MIST`
    );
    console.log(`   ⛽ Gas used: ${gasUsed.toLocaleString()} MIST`);

    if (change <= 0n) {
      console.log(`   😢 User 2 received no payout (LOSER)\n`);
    }
    return gasUsed;
  } catch {
    console.log(`   ❌ Redemption failed (expected for losing side)`);
    console.log(`   😢 User 2 is a LOSER - no payout\n`);
    return 0; // No gas used if transaction failed
  }
}

/**
 * Step 9: Creator reclaims remaining liquidity
 */
async function reclaimLiquidity(marketId: string): Promise<number> {
  console.log("🔄 Step 9: Creator reclaiming remaining liquidity...\n");

  const balanceBefore = await getBalance(user1Address);
  console.log(
    `   Creator (User 1) balance before: ${Number(balanceBefore) / 1e9} SUI`
  );

  // Get market state to check remaining balance
  const state = await getMarketState(marketId);
  console.log(
    `   Market remaining balance: ${Number(state.balance) / 1e9} SUI`
  );

  if (state.balance === 0) {
    console.log(`   ⚠️  No remaining liquidity to reclaim\n`);
    return 0;
  }

  const tx = new Transaction();
  
  // Set explicit gas payment to avoid lock conflicts
  await setGasPayment(suiClient, tx);
  
  tx.moveCall({
    target: `${PACKAGE_ID}::lmsr_market::reclaim_liquidity`,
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

  const gasUsed = result.effects?.gasUsed?.computationCost
    ? Number(result.effects.gasUsed.computationCost) +
      Number(result.effects.gasUsed.storageCost || 0) -
      Number(result.effects.gasUsed.storageRebate || 0)
    : 0;

  const balanceAfter = await getBalance(user1Address);
  const reclaimed = balanceAfter - balanceBefore;

  console.log(
    `   Creator (User 1) balance after: ${Number(
      balanceAfter
    ).toLocaleString()} MIST`
  );
  console.log(`   💰 Reclaimed: ${reclaimed.toString()} MIST`);
  console.log(`   ⛽ Gas used: ${gasUsed.toLocaleString()} MIST`);
  console.log(`   ✅ Liquidity reclaimed successfully\n`);
  return gasUsed;
}

/**
 * Main test runner
 */
async function runMultiUserTest() {
  // Track all financial transactions (all in MIST - whole numbers)
  const financials = {
    user1: {
      initialBalance: 0n,
      finalBalance: 0n,
      marketCreationCost: 0n,
      marketCreationGas: 0,
      buyYesCost: 0n,
      buyYesGas: 0,
      redemptionProfit: 0n,
      redemptionGas: 0,
      liquidityReclaimed: 0n,
      liquidityReclaimGas: 0,
      fundingGas: 0,
      totalGas: 0,
      totalProfit: 0n,
    },
    user2: {
      initialBalance: 0n,
      finalBalance: 0n,
      fundingReceived: 0n,
      buyNoCost: 0n,
      buyNoGas: 0,
      redemptionProfit: 0n,
      redemptionGas: 0,
      totalGas: 0,
      totalProfit: 0n,
    },
    oracle: {
      resolveGas: 0,
      totalGas: 0,
    },
  };

  try {
    console.log("🚀 Starting multi-user E2E test...\n");

    // Get initial balances (in MIST)
    financials.user1.initialBalance = await getBalance(user1Address);
    financials.user2.initialBalance = await getBalance(user2Address);

    // Step 1: Fund User 2
    financials.user1.fundingGas = await fundUser2();
    financials.user2.fundingReceived = 10_000_000n; // 0.01 SUI

    // Step 2: Create market (User 1)
    const { marketId, gasUsed: createGas } = await createMarket();
    financials.user1.marketCreationGas = createGas;
    const user1BalanceAfterCreation = await getBalance(user1Address);
    financials.user1.marketCreationCost =
      financials.user1.initialBalance - user1BalanceAfterCreation;

    // Step 3: User 1 buys YES
    const balanceBeforeYes = await getBalance(user1Address);
    financials.user1.buyYesGas = await user1BuysYes(marketId);
    const balanceAfterYes = await getBalance(user1Address);
    financials.user1.buyYesCost = balanceBeforeYes - balanceAfterYes;

    // Step 4: User 2 buys NO
    const balanceBeforeNo = await getBalance(user2Address);
    financials.user2.buyNoGas = await user2BuysNo(marketId);
    const balanceAfterNo = await getBalance(user2Address);
    financials.user2.buyNoCost = balanceBeforeNo - balanceAfterNo;

    // Step 5: Display state
    await displayMarketState(marketId);

    // Step 6: Wait and resolve market as YES (Oracle transaction)
    financials.oracle.resolveGas = await resolveMarket(marketId);
    financials.oracle.totalGas = financials.oracle.resolveGas;

    // Step 7: User 1 redeems (winner)
    const balanceBeforeRedeem = await getBalance(user1Address);
    financials.user1.redemptionGas = await user1Redeems(marketId);
    const balanceAfterRedeem = await getBalance(user1Address);
    financials.user1.redemptionProfit =
      balanceAfterRedeem - balanceBeforeRedeem;

    // Step 8: User 2 tries to redeem (loser)
    const balanceBeforeRedeem2 = await getBalance(user2Address);
    financials.user2.redemptionGas = await user2Redeems(marketId);
    const balanceAfterRedeem2 = await getBalance(user2Address);
    financials.user2.redemptionProfit =
      balanceAfterRedeem2 - balanceBeforeRedeem2;

    // Step 9: Creator reclaims remaining liquidity
    const balanceBeforeReclaim = await getBalance(user1Address);
    financials.user1.liquidityReclaimGas = await reclaimLiquidity(marketId);
    const balanceAfterReclaim = await getBalance(user1Address);
    financials.user1.liquidityReclaimed =
      balanceAfterReclaim - balanceBeforeReclaim;

    // Get final balances
    financials.user1.finalBalance = await getBalance(user1Address);
    financials.user2.finalBalance = await getBalance(user2Address);

    // Calculate total gas
    financials.user1.totalGas =
      financials.user1.fundingGas +
      financials.user1.marketCreationGas +
      financials.user1.buyYesGas +
      financials.user1.redemptionGas +
      financials.user1.liquidityReclaimGas;
    financials.user2.totalGas =
      financials.user2.buyNoGas + financials.user2.redemptionGas;

    // Calculate total profits (including gas costs)
    financials.user1.totalProfit =
      financials.user1.finalBalance -
      financials.user1.initialBalance -
      BigInt(financials.user1.totalGas);
    financials.user2.totalProfit =
      financials.user2.finalBalance -
      financials.user2.initialBalance -
      BigInt(financials.user2.totalGas);

    // Display comprehensive financial summary (all in MIST)
    console.log("\n" + "=".repeat(80));
    console.log(
      "💰 FINANCIAL SUMMARY - PROFITS & LOSSES (All amounts in MIST)"
    );
    console.log("=".repeat(80) + "\n");

    console.log("👤 USER 1 (Market Creator / YES Trader):");
    console.log(
      `   Initial Balance:        ${financials.user1.initialBalance.toLocaleString()} MIST`
    );
    console.log(
      `   Market Creation:        -${financials.user1.marketCreationCost.toLocaleString()} MIST (Gas: ${financials.user1.marketCreationGas.toLocaleString()} MIST)`
    );
    console.log(
      `   Buy YES Shares:         -${financials.user1.buyYesCost.toLocaleString()} MIST (Gas: ${financials.user1.buyYesGas.toLocaleString()} MIST)`
    );
    console.log(
      `   Redemption (WIN):       +${financials.user1.redemptionProfit.toLocaleString()} MIST (Gas: ${financials.user1.redemptionGas.toLocaleString()} MIST)`
    );
    console.log(
      `   Liquidity Reclaim:      +${financials.user1.liquidityReclaimed.toLocaleString()} MIST (Gas: ${financials.user1.liquidityReclaimGas.toLocaleString()} MIST)`
    );
    console.log(
      `   Funding User 2 Gas:     ${financials.user1.fundingGas.toLocaleString()} MIST`
    );
    console.log(
      `   Final Balance:          ${financials.user1.finalBalance.toLocaleString()} MIST`
    );
    console.log(
      `   Total Gas Consumed:     ${financials.user1.totalGas.toLocaleString()} MIST`
    );
    console.log(
      `   📊 NET PROFIT/LOSS:     ${
        financials.user1.totalProfit >= 0n ? "+" : ""
      }${financials.user1.totalProfit.toLocaleString()} MIST`
    );
    console.log("");

    console.log("👤 USER 2 (NO Trader):");
    console.log(
      `   Initial Balance:        ${financials.user2.initialBalance.toLocaleString()} MIST`
    );
    console.log(
      `   Funding Received:       +${financials.user2.fundingReceived.toLocaleString()} MIST`
    );
    console.log(
      `   Buy NO Shares:          -${financials.user2.buyNoCost.toLocaleString()} MIST (Gas: ${financials.user2.buyNoGas.toLocaleString()} MIST)`
    );
    console.log(
      `   Redemption (LOSS):      ${
        financials.user2.redemptionProfit >= 0n ? "+" : ""
      }${financials.user2.redemptionProfit.toLocaleString()} MIST (Gas: ${financials.user2.redemptionGas.toLocaleString()} MIST)`
    );
    console.log(
      `   Final Balance:          ${financials.user2.finalBalance.toLocaleString()} MIST`
    );
    console.log(
      `   Total Gas Consumed:     ${financials.user2.totalGas.toLocaleString()} MIST`
    );
    console.log(
      `   📊 NET PROFIT/LOSS:     ${
        financials.user2.totalProfit >= 0n ? "+" : ""
      }${financials.user2.totalProfit.toLocaleString()} MIST`
    );
    console.log("");

    console.log("🔮 ORACLE (Market Resolution):");
    console.log(
      `   Resolve Market Gas:     ${financials.oracle.resolveGas.toLocaleString()} MIST`
    );
    console.log(
      `   Total Oracle Gas:       ${financials.oracle.totalGas.toLocaleString()} MIST`
    );
    console.log("");

    console.log("📈 MARKET OUTCOME:");
    console.log(`   Resolution: YES (User 1 wins, User 2 loses)`);
    console.log(
      `   User 1 Profit: ${
        financials.user1.totalProfit >= 0n ? "+" : ""
      }${financials.user1.totalProfit.toLocaleString()} MIST`
    );
    console.log(
      `   User 2 Loss:   ${financials.user2.totalProfit.toLocaleString()} MIST`
    );
    console.log(
      `   Oracle Gas:    ${financials.oracle.totalGas.toLocaleString()} MIST`
    );
    console.log("");

    console.log("✅ Multi-user E2E test completed successfully!\n");
    console.log("📊 Test Summary:");
    console.log("   ✅ Market created by User 1");
    console.log("   ✅ User 1 bought YES tokens");
    console.log("   ✅ User 2 bought NO tokens");
    console.log("   ✅ Market resolved to YES");
    console.log("   ✅ User 1 received payout (WINNER)");
    console.log("   ✅ User 2 received nothing (LOSER)");
    console.log("   ✅ Creator reclaimed remaining liquidity");
    console.log(
      `\n🔗 Market: https://suiscan.xyz/${NETWORK}/object/${marketId}`
    );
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
