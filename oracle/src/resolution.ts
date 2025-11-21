import { SuiClient } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

export class ResolutionService {
  private client: SuiClient;
  private keypair: Ed25519Keypair;

  constructor(client: SuiClient) {
    console.log("🔧 [RESOLUTION] Initializing ResolutionService...");
    this.client = client;

    // Load oracle keypair from environment
    const privateKey = process.env.ORACLE_PRIVATE_KEY;
    if (!privateKey) {
      console.error("❌ [RESOLUTION] ORACLE_PRIVATE_KEY not set");
      throw new Error('ORACLE_PRIVATE_KEY not set');
    }

    console.log("   Loading oracle keypair...");
    // Handle both hex format and Sui private key format (suiprivkey1...)
    if (privateKey.startsWith('suiprivkey')) {
      // Sui private key format - parse directly
      this.keypair = Ed25519Keypair.fromSecretKey(privateKey);
      console.log("   ✅ Keypair loaded (Sui format)");
    } else {
      // Hex format
      this.keypair = Ed25519Keypair.fromSecretKey(
        Buffer.from(privateKey, 'hex')
      );
      console.log("   ✅ Keypair loaded (hex format)");
    }
    
    console.log("✅ [RESOLUTION] ResolutionService initialized");
  }

  async submitResolution(
    marketId: string,
    outcome: boolean,
    confidence: number
  ): Promise<string> {
    const startTime = Date.now();
    // Convert boolean outcome to winning_outcome index (0 = YES/true, 1 = NO/false)
    const winningOutcome = outcome ? 0 : 1;

    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("📝 [RESOLUTION] Submitting resolution...");
    console.log(`   Market ID: ${marketId}`);
    console.log(`   Outcome: ${outcome ? "YES" : "NO"} (index: ${winningOutcome})`);
    console.log(`   Confidence: ${(confidence * 100).toFixed(2)}%`);

    const packageId = process.env.PACKAGE_ID;
    if (!packageId) {
      console.error("❌ [RESOLUTION] PACKAGE_ID not set");
      throw new Error('PACKAGE_ID not set');
    }

    const oracleCapId = process.env.ORACLE_CAP_ID;
    if (!oracleCapId) {
      console.error("❌ [RESOLUTION] ORACLE_CAP_ID not set");
      throw new Error('ORACLE_CAP_ID not set');
    }

    console.log("📝 [RESOLUTION] Building transaction...");
    console.log(`   Target: ${packageId}::lmsr_market::resolve_market`);
    console.log(`   Oracle Cap ID: ${oracleCapId}`);
    
    const tx = new Transaction();

    // Use LMSR market resolution with winning_outcome index
    tx.moveCall({
      target: `${packageId}::lmsr_market::resolve_market`,
      arguments: [
        tx.object(marketId),
        tx.pure.u64(winningOutcome),
        tx.object(oracleCapId),
      ],
    });

    console.log("📤 [RESOLUTION] Signing and executing transaction...");
    const txStart = Date.now();
    const result = await this.client.signAndExecuteTransaction({
      signer: this.keypair,
      transaction: tx,
    });
    const txTime = Date.now() - txStart;
    
    const totalTime = Date.now() - startTime;
    console.log(`   ✅ Transaction executed in ${txTime}ms`);
    console.log(`   Transaction digest: ${result.digest}`);
    console.log(`   Effects status: ${result.effects?.status?.status || "unknown"}`);
    console.log(`✅ [RESOLUTION] Resolution submitted successfully`);
    console.log(`   Total processing time: ${totalTime}ms`);
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

    return result.digest;
  }
}
