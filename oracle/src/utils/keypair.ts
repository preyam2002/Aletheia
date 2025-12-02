import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";

/**
 * Load oracle keypair from environment variable
 * Supports both hex format and Sui private key format (suiprivkey1...)
 */
export function loadKeypairFromEnv(): Ed25519Keypair {
  const privateKey = process.env.ORACLE_PRIVATE_KEY;
  if (!privateKey) {
    throw new Error("ORACLE_PRIVATE_KEY not set");
  }

  if (privateKey.startsWith("suiprivkey")) {
    return Ed25519Keypair.fromSecretKey(privateKey);
  } else {
    return Ed25519Keypair.fromSecretKey(Buffer.from(privateKey, "hex"));
  }
}





