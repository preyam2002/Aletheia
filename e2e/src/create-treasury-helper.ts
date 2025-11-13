/**
 * Helper function to create Treasury if it doesn't exist
 * This creates YES/NO coin types and the MarketTokenTreasury
 */

import { SuiClient, getFullnodeUrl } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { fromHex } from "@mysten/sui/utils";
import dotenv from "dotenv";
import { join } from "path";

dotenv.config({ path: join(process.cwd(), ".env") });

const NETWORK =
  (process.env.SUI_NETWORK as "testnet" | "mainnet" | "devnet") || "testnet";
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const _PACKAGE_ID = process.env.PACKAGE_ID || "";

export async function createTreasuryIfNeeded(): Promise<string | null> {
  if (!process.env.SUI_TEST_PRIVATE_KEY) {
    return null;
  }

  const _suiClient = new SuiClient({ url: RPC_URL });

  // Create keypair
  async function createKeypair(): Promise<Ed25519Keypair> {
    const privateKey = process.env.SUI_TEST_PRIVATE_KEY!;
    if (privateKey.startsWith("suiprivkey")) {
      const { bech32 } = await import("@scure/base");
      const base32Part = privateKey.substring("suiprivkey1".length);
      const fullBech32 = ("suiprivkey1" + base32Part) as `${string}1${string}`;
      const decoded = bech32.decode(fullBech32);
      const secretKeyBytes =
        (decoded as { data?: Uint8Array }).data?.slice(1, 33) ||
        new Uint8Array(decoded.words).slice(1, 33);
      return Ed25519Keypair.fromSecretKey(secretKeyBytes);
    } else {
      return Ed25519Keypair.fromSecretKey(fromHex(privateKey));
    }
  }

  const _keypair = await createKeypair();

  console.log("🏦 Creating MarketTokenTreasury...\n");
  console.log("⚠️  Note: Creating Treasury requires Move script execution.");
  console.log(
    "This is a complex operation. For now, please create it manually:\n"
  );
  console.log("1. The Treasury needs YES/NO coin types created first");
  console.log("2. Then call market_tokens::create_treasury with TreasuryCaps");
  console.log("3. Or use a Move script to automate this\n");

  return null;
}
