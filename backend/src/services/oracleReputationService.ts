import { SuiClient } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import axios from 'axios';

export class OracleReputationService {
  private suiClient: SuiClient;
  private keypair: Ed25519Keypair;
  private packageId: string;
  private registryId?: string;
  private oracleReputationId?: string;
  private oracleId?: string;
  private backendUrl: string;

  constructor(
    suiClient: SuiClient,
    keypair: Ed25519Keypair,
    packageId: string,
    registryId?: string,
    oracleReputationId?: string,
    oracleId?: string,
    backendUrl: string = 'http://localhost:4001'
  ) {
    this.suiClient = suiClient;
    this.keypair = keypair;
    this.packageId = packageId;
    this.registryId = registryId;
    this.oracleReputationId = oracleReputationId;
    this.oracleId = oracleId;
    this.backendUrl = backendUrl;

    console.log('🔧 [OracleReputation] Initializing service...');
    if (oracleReputationId) {
      console.log(`   Oracle Reputation ID: ${oracleReputationId}`);
    }
    if (oracleId) {
      console.log(`   Oracle ID (Backend): ${oracleId}`);
    }
    console.log(`   Backend URL: ${backendUrl}`);
  }

  /**
   * Record a market resolution on-chain in the OracleRegistry
   */
  async recordResolutionOnChain(
    marketId: string,
    wasCorrect: boolean,
    confidence: number, // 0-1, will be converted to 0-100
    responseTimeMs: number
  ): Promise<string | null> {
    if (!this.oracleReputationId || !this.registryId) {
      console.log('ℹ️  [OracleReputation] Skipping on-chain recording (not configured)');
      return null;
    }

    try {
      console.log(`📝 [OracleReputation] Recording resolution on-chain for ${marketId}...`);

      const tx = new Transaction();

      // Convert confidence from 0-1 to 0-100
      const confidenceInt = Math.round(confidence * 100);

      tx.moveCall({
        target: `${this.packageId}::oracle_reputation::record_resolution`,
        arguments: [
          tx.object(this.oracleReputationId),
          tx.pure.id(marketId),
          tx.pure.bool(wasCorrect),
          tx.pure.u64(confidenceInt),
          tx.pure.u64(responseTimeMs),
        ],
      });

      const result = await this.suiClient.signAndExecuteTransaction({
        signer: this.keypair,
        transaction: tx,
        options: {
          showEffects: true,
        },
      });

      if (result.effects?.status?.status === 'success') {
        console.log(`✅ [OracleReputation] Resolution recorded on-chain: ${result.digest}`);
        return result.digest;
      } else {
        console.error('❌ [OracleReputation] Transaction failed:', result.effects?.status);
        return null;
      }
    } catch (error) {
      console.error('❌ [OracleReputation] Error recording resolution on-chain:', error);
      return null; // Non-critical, don't throw
    }
  }

  /**
   * Update backend oracle metrics after resolution
   */
  async updateBackendMetrics(
    correct: boolean,
    responseTime: number,
    feesEarned: number = 0
  ): Promise<void> {
    if (!this.oracleId) {
      console.log('ℹ️  [OracleReputation] Skipping backend metrics update (ORACLE_ID not configured)');
      return;
    }

    try {
      console.log(`📊 [OracleReputation] Updating backend metrics for oracle ${this.oracleId}...`);

      await axios.post(
        `${this.backendUrl}/api/oracles/${this.oracleId}/update-metrics`,
        {
          correct,
          responseTime,
          feesEarned,
        },
        { timeout: 10000 }
      );

      console.log('✅ [OracleReputation] Backend metrics updated');
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error(
          '❌ [OracleReputation] Backend metrics update error:',
          error.response?.data || error.message
        );
      } else {
        console.error('❌ [OracleReputation] Backend metrics update error:', error);
      }
      // Don't throw - backend update is not critical
    }
  }
}

// Singleton instance
let oracleReputationService: OracleReputationService | null = null;

export function initializeOracleReputationService(
  suiClient: SuiClient,
  keypair: Ed25519Keypair,
  packageId: string
): OracleReputationService {
  const registryId = process.env.ORACLE_REGISTRY_ID;
  const oracleReputationId = process.env.ORACLE_REPUTATION_ID;
  const oracleId = process.env.ORACLE_ID;
  const backendUrl = process.env.BACKEND_URL || 'http://localhost:4001';

  oracleReputationService = new OracleReputationService(
    suiClient,
    keypair,
    packageId,
    registryId,
    oracleReputationId,
    oracleId,
    backendUrl
  );

  console.log('✅ [OracleReputation] Service initialized');
  return oracleReputationService;
}

export function getOracleReputationService(): OracleReputationService | null {
  return oracleReputationService;
}
