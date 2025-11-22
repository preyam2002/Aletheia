import { SuiClient } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

export class ResolutionService {
  private client: SuiClient;
  private keypair: Ed25519Keypair;

  constructor(client: SuiClient) {
    this.client = client;

    // Load oracle keypair from environment
    const privateKey = process.env.ORACLE_PRIVATE_KEY;
    if (!privateKey) {
      console.error("❌ ORACLE_PRIVATE_KEY not set");
      throw new Error('ORACLE_PRIVATE_KEY not set');
    }

    // Handle both hex format and Sui private key format (suiprivkey1...)
    if (privateKey.startsWith('suiprivkey')) {
      this.keypair = Ed25519Keypair.fromSecretKey(privateKey);
    } else {
      this.keypair = Ed25519Keypair.fromSecretKey(
        Buffer.from(privateKey, 'hex')
      );
    }
  }

  async submitResolution(
    marketId: string,
    winningOutcomeIndex: number,
    confidence: number
  ): Promise<string> {
    // Validate outcome index
    if (winningOutcomeIndex < 0) {
      throw new Error(`Invalid winning outcome index: ${winningOutcomeIndex}`);
    }

    const winningOutcome = winningOutcomeIndex;

    const packageId = process.env.PACKAGE_ID;
    if (!packageId) {
      console.error("❌ PACKAGE_ID not set");
      throw new Error('PACKAGE_ID not set');
    }

    const oracleCapId = process.env.ORACLE_CAP_ID;
    if (!oracleCapId) {
      console.error("❌ ORACLE_CAP_ID not set");
      throw new Error('ORACLE_CAP_ID not set');
    }
    
    const tx = new Transaction();

    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    
    // Use LMSR market resolution with winning_outcome index
    tx.moveCall({
      target: `${packageId}::lmsr_market::resolve_market`,
      arguments: [
        tx.object(marketId),
        tx.object(CLOCK_OBJECT_ID), // Clock object
        tx.pure.u64(winningOutcome),
        tx.object(oracleCapId),
      ],
    });

    const result = await this.client.signAndExecuteTransaction({
      signer: this.keypair,
      transaction: tx,
    });

    return result.digest;
  }
}
