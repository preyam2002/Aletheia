/**
 * Try to redeem directly from a specific market to see what happens
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";
import { fromHex } from "@mysten/sui/utils";
import dotenv from "dotenv";
import { setGasPayment } from "./utils/test-helpers";

dotenv.config();

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || "";

if (!PACKAGE_ID) {
  throw new Error("PACKAGE_ID environment variable is required");
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error("SUI_TEST_PRIVATE_KEY required");
}

const suiClient = new SuiClient({ url: RPC_URL });

function createKeypair(): Ed25519Keypair {
  const privateKey = process.env.SUI_TEST_PRIVATE_KEY!;
  if (privateKey.startsWith("suiprivkey")) {
    return Ed25519Keypair.fromSecretKey(privateKey as any);
  } else {
    return Ed25519Keypair.fromSecretKey(fromHex(privateKey));
  }
}

const keypair = createKeypair();
const address = keypair.toSuiAddress();

// Markets that are resolved and address has YES shares according to events
const marketsToTry = [
  "0x6440f7bfe8c74fe0e896efa8bf5101dfb468086aa3a6056034f70dc6deb0cf67",
  "0xac3fc9255d5a0447ddaccb80b5231795362daabe294e9fe459c35c75837f56e2",
  "0x77447174aa4a4afd44cfa6365b0203e2d5c41f99743001a944df5e565c6d075c",
  "0xfd6eabd34572be7392c258629ddbf5ca81c096b487ae917696278ba05a0e39a1",
  "0xb6a5e3c60a22a08bc2a2fb50768bfc0e12ebbe62b927c1ff9c1cf96623d94604",
];

async function tryRedeem(marketId: string) {
  console.log(`\n💰 Attempting to redeem from market: ${marketId.substring(0, 16)}...`);
  
  try {
    const tx = new Transaction();
    
    // Set explicit gas payment to avoid lock conflicts
    await setGasPayment(suiClient, tx);
    
    tx.setGasBudget(100_000_000);
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::redeem`,
      arguments: [tx.object(marketId)],
    });

    const result = await suiClient.signAndExecuteTransaction({
      signer: keypair,
      transaction: tx,
      options: {
        showBalanceChanges: true,
        showEffects: true,
      },
    });

    await suiClient.waitForTransaction({ digest: result.digest });

    const balanceChange = result.balanceChanges?.find(
      (change) => change.owner === address
    );

    if (balanceChange && Number(balanceChange.amount) > 0) {
      console.log(`   ✅ SUCCESS! Redeemed: ${Number(balanceChange.amount) / 1_000_000_000} SUI`);
      return Number(balanceChange.amount) / 1_000_000_000;
    } else {
      console.log(`   ⚠️  No balance change`);
      return 0;
    }
  } catch (error: any) {
    if (error.message?.includes("NotWinner") || error.message?.includes("5")) {
      console.log(`   ❌ No winning shares (already redeemed or never had shares)`);
    } else {
      console.log(`   ❌ Error: ${error.message}`);
    }
    return 0;
  }
}

async function main() {
  console.log("🔍 Trying direct redemption from resolved markets...");
  console.log(`Address: ${address}\n`);

  let totalRecovered = 0;

  for (const marketId of marketsToTry) {
    const recovered = await tryRedeem(marketId);
    totalRecovered += recovered;
  }

  console.log(`\n💰 Total Recovered: ${totalRecovered} SUI\n`);
}

main().catch(console.error);





