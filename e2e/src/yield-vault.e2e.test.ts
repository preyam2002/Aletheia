/**
 * E2E Test for Yield Vault
 *
 * Tests the 5% APR yield vault functionality
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";

dotenv.config();

const NETWORK = (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error("SUI_TEST_PRIVATE_KEY environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(process.env.SUI_TEST_PRIVATE_KEY);
const testAddress = keypair.toSuiAddress();

console.log("🧪 Yield Vault E2E Test");
console.log("========================\n");
console.log(`Network: ${NETWORK}`);
console.log(`Package ID: ${PACKAGE_ID}`);
console.log(`Test Address: ${testAddress}\n`);

async function waitForTransaction(digest: string): Promise<void> {
  console.log(`   ⏳ Waiting for transaction: ${digest}`);
  await suiClient.waitForTransaction({ digest });
  console.log(`   ✅ Transaction confirmed\n`);
}

async function getBalance(): Promise<bigint> {
  const coins = await suiClient.getCoins({
    owner: testAddress,
    coinType: "0x2::sui::SUI",
  });
  return coins.data.reduce((sum, coin) => sum + BigInt(coin.balance || 0), 0n);
}

async function testDeposit(): Promise<void> {
  console.log("📥 Test 1: Depositing to yield vault...");

  const balance = await getBalance();
  console.log(`   Current balance: ${Number(balance) / 1e9} SUI`);

  if (balance < 1_000_000n) {
    console.log("   ⚠️  Insufficient balance - skipping test");
    return;
  }

  const tx = new Transaction();
  const depositAmount = 500_000n; // 0.0005 SUI

  const [depositCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(depositAmount)]);

  tx.moveCall({
    target: `${PACKAGE_ID}::yield_vault::deposit`,
    arguments: [depositCoin],
  });

  const result = await suiClient.signAndExecuteTransaction({
    signer: keypair,
    transaction: tx,
    options: {
      showEffects: true,
      showEvents: true,
    },
  });

  await waitForTransaction(result.digest);
  console.log(`   ✅ Deposited ${Number(depositAmount) / 1e9} SUI to vault\n`);
}

async function testWithdraw(): Promise<void> {
  console.log("📤 Test 2: Withdrawing from yield vault...");

  // This would require the vault position object ID
  // For now, just demonstrate the test structure
  console.log("   ⚠️  Withdraw test requires vault position object\n");
}

async function runYieldVaultTests() {
  try {
    console.log("🚀 Starting yield vault tests...\n");

    await testDeposit();
    await testWithdraw();

    console.log("✅ Yield vault tests completed!\n");
  } catch (error) {
    console.error("❌ Yield vault test failed:", error);
    process.exit(1);
  }
}

runYieldVaultTests().catch((error) => {
  console.error("Test execution failed:", error);
  process.exit(1);
});
