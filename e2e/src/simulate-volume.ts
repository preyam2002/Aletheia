/**
 * Market Volume Simulation Script
 *
 * Creates wallets, funds them, creates random markets, and simulates trading activity
 * to generate volume on the Aletheia prediction market platform.
 *
 * Usage: npx tsx simulate-volume.ts
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";

dotenv.config();

// Configuration
const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";
const TREASURY_ID = process.env.TREASURY_ID || "";
const MAIN_PRIVATE_KEY = process.env.SUI_TEST_PRIVATE_KEY || "";
const WALRUS_PUBLISHER =
  process.env.WALRUS_PUBLISHER ||
  process.env.WALRUS_PUBLISHER_URL ||
  "https://publisher.walrus-testnet.walrus.space";

// Simulation parameters
const NUM_WALLETS = 10;
const FUNDING_PER_WALLET = 100_000_000_000n; // 100 SUI in MIST
const NUM_MARKETS = 15; // Will create 15 markets
const TRADES_PER_WALLET_PER_MARKET = { min: 2, max: 5 };
const TRADE_AMOUNT = { min: 100_000_000, max: 5_000_000_000 }; // 0.1 - 5 SUI
const MARKET_FUNDING = 10_000_000_000n; // 10 SUI per market
const LIQUIDITY_PARAM = 1_000_000_000; // 1 SUI liquidity parameter

const CLOCK_OBJECT_ID = "0x6";

// Validation
if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}
if (!TREASURY_ID) {
  throw new Error("TREASURY_ID environment variable is required");
}
if (!MAIN_PRIVATE_KEY) {
  throw new Error("SUI_TEST_PRIVATE_KEY environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });

// Market categories
const CATEGORIES = [
  "politics",
  "crypto",
  "sports",
  "entertainment",
  "science",
  "world",
  "walrus-haulout",
  "other",
];

// Sample market questions by category
const SAMPLE_MARKETS: Array<{ statement: string; category: string }> = [
  // Crypto
  {
    statement: "Will Bitcoin reach $150,000 by June 2025?",
    category: "crypto",
  },
  { statement: "Will Ethereum 3.0 be announced in 2025?", category: "crypto" },
  { statement: "Will SUI token reach $10 by end of 2025?", category: "crypto" },
  {
    statement: "Will a new top-10 cryptocurrency emerge in 2025?",
    category: "crypto",
  },
  {
    statement: "Will Solana surpass Ethereum in daily transactions in 2025?",
    category: "crypto",
  },

  // Sports
  {
    statement: "Will Manchester City win the Premier League 2024-25?",
    category: "sports",
  },
  {
    statement: "Will the Lakers make the NBA playoffs 2025?",
    category: "sports",
  },
  {
    statement: "Will a new tennis Grand Slam record be set in 2025?",
    category: "sports",
  },

  // Politics
  {
    statement: "Will there be a major G20 summit agreement in 2025?",
    category: "politics",
  },
  {
    statement: "Will a new country join NATO by end of 2025?",
    category: "politics",
  },

  // Entertainment
  {
    statement: "Will the next Marvel movie gross $1B worldwide?",
    category: "entertainment",
  },
  {
    statement: "Will a streaming service reach 500M subscribers in 2025?",
    category: "entertainment",
  },

  // Science & Tech
  {
    statement: "Will SpaceX Starship complete an orbital flight in Q1 2025?",
    category: "science",
  },
  { statement: "Will Apple release AR glasses in 2025?", category: "science" },
  {
    statement: "Will a major AI breakthrough occur in 2025?",
    category: "science",
  },

  // World Events
  { statement: "Will a new country join the EU by 2026?", category: "world" },
  {
    statement: "Will global renewable energy exceed 50% of production in 2025?",
    category: "world",
  },

  // Walrus Hackathon
  {
    statement: "Will Walrus reach 1M daily active users by 2026?",
    category: "walrus-haulout",
  },
  {
    statement: "Will Walrus become the top decentralized storage solution?",
    category: "walrus-haulout",
  },

  // Other
  {
    statement: "Will remote work stay above 30% of global workforce in 2025?",
    category: "other",
  },
];

interface WalletInfo {
  keypair: Ed25519Keypair;
  address: string;
}

interface MarketInfo {
  id: string;
  statement: string;
  category: string;
}

interface SimulationStats {
  walletsCreated: number;
  walletsFunded: number;
  marketsCreated: number;
  tradesExecuted: number;
  totalVolumeTraded: bigint;
  errors: string[];
}

const stats: SimulationStats = {
  walletsCreated: 0,
  walletsFunded: 0,
  marketsCreated: 0,
  tradesExecuted: 0,
  totalVolumeTraded: 0n,
  errors: [],
};

/**
 * Sleep for ms milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Get random integer between min and max (inclusive)
 */
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Get SUI balance for an address
 */
async function getBalance(address: string): Promise<bigint> {
  const coins = await suiClient.getCoins({
    owner: address,
    coinType: "0x2::sui::SUI",
  });
  return coins.data.reduce((sum, coin) => sum + BigInt(coin.balance || 0), 0n);
}

/**
 * Upload data to Walrus
 */
async function uploadToWalrus(data: unknown): Promise<string> {
  const response = await fetch(`${WALRUS_PUBLISHER}/v1/blobs?epochs=5`, {
    method: "PUT",
    body: typeof data === "string" ? data : JSON.stringify(data),
    headers: { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Walrus upload failed: ${response.status}`);
  }

  const walrusData = (await response.json()) as {
    newlyCreated?: { blobObject?: { blobId?: string } };
    alreadyCertified?: { blobId?: string };
    blobId?: string;
  };

  const blobId =
    walrusData.newlyCreated?.blobObject?.blobId ||
    walrusData.alreadyCertified?.blobId ||
    walrusData.blobId;

  if (!blobId) {
    throw new Error("Failed to get blob ID from Walrus");
  }

  return blobId;
}

/**
 * Retry a function with exponential backoff
 */
async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000,
): Promise<T> {
  let lastError: unknown;
  let delay = initialDelay;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === maxRetries) throw error;

      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes("504") ||
        errorMessage.includes("timeout") ||
        errorMessage.includes("network") ||
        errorMessage.includes("locked")
      ) {
        console.log(
          `   ⚠️  Retry ${attempt + 1}/${maxRetries} after ${delay}ms...`,
        );
        await sleep(delay);
        delay = Math.min(delay * 2, 30000);
      } else {
        throw error;
      }
    }
  }

  throw lastError;
}

/**
 * Wait for transaction confirmation
 */
async function waitForTx(digest: string): Promise<void> {
  await suiClient.waitForTransaction({ digest });
}

/**
 * Create simulation wallets
 */
function createWallets(): WalletInfo[] {
  console.log("\n🔑 Creating simulation wallets...\n");
  const wallets: WalletInfo[] = [];

  for (let i = 0; i < NUM_WALLETS; i++) {
    const keypair = new Ed25519Keypair();
    const address = keypair.toSuiAddress();
    wallets.push({ keypair, address });
    console.log(`   Wallet ${i + 1}: ${address}`);
    stats.walletsCreated++;
  }

  console.log(`\n   ✅ Created ${NUM_WALLETS} wallets\n`);
  return wallets;
}

/**
 * Fund wallets from main wallet
 */
async function fundWallets(
  mainKeypair: Ed25519Keypair,
  wallets: WalletInfo[],
): Promise<void> {
  console.log("\n💸 Funding wallets...\n");

  const mainAddress = mainKeypair.toSuiAddress();
  const mainBalance = await getBalance(mainAddress);
  const requiredBalance =
    FUNDING_PER_WALLET * BigInt(wallets.length) + 1_000_000_000n; // Extra for gas

  console.log(`   Main wallet: ${mainAddress}`);
  console.log(`   Balance: ${Number(mainBalance) / 1e9} SUI`);
  console.log(`   Required: ${Number(requiredBalance) / 1e9} SUI\n`);

  if (mainBalance < requiredBalance) {
    throw new Error(
      `Insufficient balance in main wallet. Have: ${
        Number(mainBalance) / 1e9
      } SUI, Need: ${Number(requiredBalance) / 1e9} SUI`,
    );
  }

  // Fund wallets in batches to avoid transaction size limits
  const BATCH_SIZE = 5;
  for (let i = 0; i < wallets.length; i += BATCH_SIZE) {
    const batch = wallets.slice(i, i + BATCH_SIZE);

    const tx = new Transaction();
    tx.setGasBudget(100_000_000);

    for (const wallet of batch) {
      const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(FUNDING_PER_WALLET)]);
      tx.transferObjects([coin], tx.pure.address(wallet.address));
    }

    const result = await retryWithBackoff(async () => {
      return await suiClient.signAndExecuteTransaction({
        signer: mainKeypair,
        transaction: tx,
        options: { showEffects: true },
      });
    });

    await waitForTx(result.digest);

    for (const wallet of batch) {
      console.log(
        `   ✅ Funded ${wallet.address.slice(0, 10)}... with 100 SUI`,
      );
      stats.walletsFunded++;
    }

    // Small delay between batches
    if (i + BATCH_SIZE < wallets.length) {
      await sleep(2000);
    }
  }

  console.log(`\n   ✅ Funded ${wallets.length} wallets with 100 SUI each\n`);
}

/**
 * Create random markets
 */
async function createMarkets(
  creatorKeypair: Ed25519Keypair,
): Promise<MarketInfo[]> {
  console.log("\n📝 Creating markets...\n");

  const markets: MarketInfo[] = [];
  const shuffledMarkets = [...SAMPLE_MARKETS].sort(() => Math.random() - 0.5);
  const marketsToCreate = shuffledMarkets.slice(0, NUM_MARKETS);

  for (const marketData of marketsToCreate) {
    try {
      // Upload market metadata to Walrus
      const metadata = {
        statement: marketData.statement,
        category: marketData.category,
        createdAt: Date.now(),
        source: "simulation",
      };

      console.log(`   Creating: "${marketData.statement.slice(0, 50)}..."`);

      const walrusCid = await uploadToWalrus(metadata);

      // Set close and resolve times
      const now = Date.now();
      const closeTime = now + randomInt(1, 7) * 24 * 60 * 60 * 1000; // 1-7 days
      const resolveTime = closeTime + 24 * 60 * 60 * 1000; // 1 day after close

      const tx = new Transaction();
      tx.setGasBudget(100_000_000);

      const [fundingCoin] = tx.splitCoins(tx.gas, [
        tx.pure.u64(MARKET_FUNDING),
      ]);

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::create_binary_market`,
        arguments: [
          tx.pure.string(marketData.statement),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(walrusCid),
          tx.pure.u64(LIQUIDITY_PARAM),
          fundingCoin,
        ],
      });

      const result = await retryWithBackoff(async () => {
        return await suiClient.signAndExecuteTransaction({
          signer: creatorKeypair,
          transaction: tx,
          options: { showEffects: true, showObjectChanges: true },
        });
      });

      await waitForTx(result.digest);

      // Extract market ID
      const createdObjects =
        result.objectChanges?.filter(
          (change) =>
            change.type === "created" && change.objectType?.includes("Market"),
        ) || [];

      let marketId: string | undefined;
      if (createdObjects.length > 0 && "objectId" in createdObjects[0]) {
        marketId = createdObjects[0].objectId;
      }

      if (!marketId) {
        throw new Error("Market ID not found in transaction result");
      }

      markets.push({
        id: marketId,
        statement: marketData.statement,
        category: marketData.category,
      });

      stats.marketsCreated++;
      console.log(
        `   ✅ Created: ${marketId.slice(0, 15)}... (${marketData.category})`,
      );

      // Small delay between market creations
      await sleep(2000);
    } catch (error) {
      const errorMsg = `Failed to create market "${marketData.statement}": ${
        error instanceof Error ? error.message : String(error)
      }`;
      stats.errors.push(errorMsg);
      console.log(`   ❌ ${errorMsg}`);
    }
  }

  console.log(`\n   ✅ Created ${markets.length} markets\n`);
  return markets;
}

/**
 * Simulate trades on markets
 */
async function simulateTrades(
  wallets: WalletInfo[],
  markets: MarketInfo[],
): Promise<void> {
  console.log("\n💰 Simulating trades...\n");

  for (const market of markets) {
    console.log(`   Trading on: "${market.statement.slice(0, 40)}..."`);

    for (const wallet of wallets) {
      const numTrades = randomInt(
        TRADES_PER_WALLET_PER_MARKET.min,
        TRADES_PER_WALLET_PER_MARKET.max,
      );

      for (let t = 0; t < numTrades; t++) {
        try {
          const isYes = Math.random() > 0.5;
          const tradeAmount = BigInt(
            randomInt(TRADE_AMOUNT.min, TRADE_AMOUNT.max),
          );

          const tx = new Transaction();
          tx.setGasBudget(50_000_000);

          const [payment] = tx.splitCoins(tx.gas, [
            tx.pure.u64(tradeAmount + 100_000_000n),
          ]); // Extra for fees

          tx.moveCall({
            target: `${PACKAGE_ID}::lmsr_market::${
              isYes ? "buy_yes" : "buy_no"
            }`,
            arguments: [
              tx.object(market.id),
              tx.object(TREASURY_ID),
              tx.object(CLOCK_OBJECT_ID),
              tx.pure.u64(tradeAmount),
              payment,
            ],
          });

          const result = await retryWithBackoff(async () => {
            return await suiClient.signAndExecuteTransaction({
              signer: wallet.keypair,
              transaction: tx,
              options: { showEffects: true },
            });
          });

          await waitForTx(result.digest);

          stats.tradesExecuted++;
          stats.totalVolumeTraded += tradeAmount;

          // Random delay between trades
          await sleep(randomInt(1000, 3000));
        } catch (error) {
          const errorMsg = `Trade failed for wallet ${wallet.address.slice(
            0,
            10,
          )}...: ${error instanceof Error ? error.message : String(error)}`;
          stats.errors.push(errorMsg);
          // Continue with next trade
        }
      }
    }

    console.log(
      `   ✅ Trades completed for market ${market.id.slice(0, 10)}...`,
    );
  }

  console.log(`\n   ✅ Trading simulation complete\n`);
}

/**
 * Return remaining funds from simulation wallets back to main wallet
 */
async function returnFundsToMain(
  wallets: WalletInfo[],
  mainAddress: string,
): Promise<bigint> {
  console.log("\n💸 Returning funds to main wallet...\n");

  let totalReturned = 0n;
  const MIN_BALANCE_FOR_TRANSFER = 10_000_000n; // 0.01 SUI minimum to cover gas

  for (let i = 0; i < wallets.length; i++) {
    const wallet = wallets[i];
    try {
      const balance = await getBalance(wallet.address);

      if (balance < MIN_BALANCE_FOR_TRANSFER) {
        console.log(
          `   Wallet ${i + 1}: ${wallet.address.slice(0, 12)}... - Skipped (${Number(balance) / 1e9} SUI too low)`,
        );
        continue;
      }

      // Leave some for gas and send the rest
      const amountToSend = balance - 5_000_000n; // Keep 0.005 SUI for gas

      const tx = new Transaction();
      tx.setGasBudget(5_000_000);

      // Transfer all but gas reserve
      const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(amountToSend)]);
      tx.transferObjects([coin], tx.pure.address(mainAddress));

      const result = await retryWithBackoff(async () => {
        return await suiClient.signAndExecuteTransaction({
          signer: wallet.keypair,
          transaction: tx,
          options: { showEffects: true },
        });
      });

      await waitForTx(result.digest);

      totalReturned += amountToSend;
      console.log(
        `   ✅ Wallet ${i + 1}: Returned ${Number(amountToSend) / 1e9} SUI`,
      );

      await sleep(1000);
    } catch (error) {
      console.log(
        `   ❌ Wallet ${i + 1}: Failed - ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  console.log(`\n   ✅ Total returned: ${Number(totalReturned) / 1e9} SUI\n`);
  return totalReturned;
}

/**
 * Print simulation summary
 */
function printSummary(): void {
  console.log("\n" + "=".repeat(60));
  console.log("📊 SIMULATION SUMMARY");
  console.log("=".repeat(60) + "\n");

  console.log(`   🔑 Wallets Created: ${stats.walletsCreated}`);
  console.log(`   💸 Wallets Funded: ${stats.walletsFunded}`);
  console.log(`   📝 Markets Created: ${stats.marketsCreated}`);
  console.log(`   💰 Trades Executed: ${stats.tradesExecuted}`);
  console.log(
    `   📈 Total Volume: ${Number(stats.totalVolumeTraded) / 1e9} SUI`,
  );

  if (stats.errors.length > 0) {
    console.log(`\n   ❌ Errors (${stats.errors.length}):`);
    stats.errors
      .slice(0, 5)
      .forEach((err) => console.log(`      - ${err.slice(0, 80)}...`));
    if (stats.errors.length > 5) {
      console.log(`      ... and ${stats.errors.length - 5} more`);
    }
  }

  console.log("\n" + "=".repeat(60) + "\n");
}

/**
 * Main simulation runner
 */
async function main(): Promise<void> {
  console.log("\n🚀 Aletheia Market Volume Simulation");
  console.log("=====================================\n");
  console.log(`Network: ${NETWORK}`);
  console.log(`RPC: ${RPC_URL}`);
  console.log(`Package: ${PACKAGE_ID}`);
  console.log(`Treasury: ${TREASURY_ID}`);

  try {
    // Load main wallet from private key
    const mainKeypair = Ed25519Keypair.fromSecretKey(MAIN_PRIVATE_KEY);
    console.log(`\nMain Wallet: ${mainKeypair.toSuiAddress()}`);

    // Step 1: Create wallets
    const wallets = createWallets();

    // Step 2: Fund wallets
    await fundWallets(mainKeypair, wallets);

    // Step 3: Create markets (use main wallet as creator)
    const markets = await createMarkets(mainKeypair);

    if (markets.length === 0) {
      throw new Error(
        "No markets were created. Cannot proceed with trading simulation.",
      );
    }

    // Step 4: Simulate trades
    await simulateTrades(wallets, markets);

    // Step 5: Return remaining funds to main wallet
    const mainAddress = mainKeypair.toSuiAddress();
    await returnFundsToMain(wallets, mainAddress);

    // Print summary
    printSummary();

    console.log("✅ Simulation completed successfully!\n");
  } catch (error) {
    console.error(
      "\n❌ Simulation failed:",
      error instanceof Error ? error.message : String(error),
    );
    printSummary();
    process.exit(1);
  }
}

// Run the simulation
main();
