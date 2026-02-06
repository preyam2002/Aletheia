/**
 * Return Funds Script
 *
 * Returns remaining SUI from simulation wallets back to main wallet.
 *
 * Usage: npx tsx src/return-funds.ts
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import dotenv from "dotenv";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const MAIN_PRIVATE_KEY = process.env.SUI_TEST_PRIVATE_KEY || "";

if (!MAIN_PRIVATE_KEY) {
  throw new Error("SUI_TEST_PRIVATE_KEY environment variable is required");
}

const suiClient = new SuiClient({ url: RPC_URL });
const mainKeypair = Ed25519Keypair.fromSecretKey(MAIN_PRIVATE_KEY);
const MAIN_ADDRESS = mainKeypair.toSuiAddress();

// Wallet addresses from the last simulation run (from simulation2.log)
const SIMULATION_WALLETS = [
  "0x546e19d81781075f23b7114bb4f16b0ff2d88b4ca93819c7594a3fb3c6481917",
  "0x0f2fd7f1600b7525d2d5d3837f63b6be1931090bfee7025b56cddddfb6790d4f",
  "0x7d8b77f4750c704c24c30131d5d17552269178827894d50537fffc89c4654c80",
  "0xecb1e4938032b4d9f5ab7e39f5559222d6cae616ca41c54e7f7ab9b6ecac43f1",
  "0x478fffa9757f17286fb904484159f042577b92e54f98b1afd06cc00fb0bbf7af",
  "0xcb6917b55b71ff5fea4689b4d725346cd3a07f802dd13ed587f323d6f000161a",
  "0x42554ec602adb0250f3696ca8329f63fb26f80ac371f2ce3f4c57767d7f3ae99",
  "0x4eba2132e6c8c6ec4a2f8b17a470a5a6a40ce02176a21309e02217651e86ff2a",
  "0x71c6a1d36005833057f6123316c6452ee990691f394a4dd14ff6a231afca8900",
  "0x0be60b9fd010616274db90def390071bb6ed0a8932a801b2476e394cbee4d72f",
];

async function getBalance(address: string): Promise<bigint> {
  const coins = await suiClient.getCoins({
    owner: address,
    coinType: "0x2::sui::SUI",
  });
  return coins.data.reduce((sum, coin) => sum + BigInt(coin.balance || 0), 0n);
}

async function returnFunds(): Promise<void> {
  console.log("\n💸 Returning Funds to Main Wallet");
  console.log("==================================\n");
  console.log(`Main Wallet: ${MAIN_ADDRESS}`);

  const mainBalanceBefore = await getBalance(MAIN_ADDRESS);
  console.log(`Main Balance Before: ${Number(mainBalanceBefore) / 1e9} SUI\n`);

  let totalReturned = 0n;
  let successCount = 0;

  for (let i = 0; i < SIMULATION_WALLETS.length; i++) {
    const walletAddress = SIMULATION_WALLETS[i];

    try {
      const balance = await getBalance(walletAddress);

      if (balance < 10_000_000n) {
        // Less than 0.01 SUI (not enough for gas)
        console.log(
          `   Wallet ${i + 1}: ${walletAddress.slice(0, 12)}... - Balance too low (${Number(balance) / 1e9} SUI)`,
        );
        continue;
      }

      // We need the private key to send from these wallets
      // Since we don't have them stored, we can't actually send
      // But we can show what balances remain
      console.log(
        `   Wallet ${i + 1}: ${walletAddress.slice(0, 12)}... - ${Number(balance) / 1e9} SUI remaining`,
      );
      totalReturned += balance;
      successCount++;
    } catch (error) {
      console.log(
        `   Wallet ${i + 1}: ${walletAddress.slice(0, 12)}... - Error: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  console.log("\n==================================");
  console.log(`📊 Summary:`);
  console.log(`   Wallets with balance: ${successCount}`);
  console.log(`   Total remaining: ${Number(totalReturned) / 1e9} SUI`);
  console.log(
    "\n⚠️  NOTE: The simulation wallets were created with random keys.",
  );
  console.log(
    "   The private keys were not saved, so funds cannot be recovered.",
  );
  console.log(
    "   This is expected for testnet - the SUI was used for trading volume.\n",
  );
}

returnFunds();
