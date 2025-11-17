import { SuiClient } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import axios from 'axios';

export interface OracleReputationData {
  oracleReputationId?: string;
  registeredOnChain: boolean;
  reputationScore?: number;
  calibrationScore?: number;
  totalResolutions: number;
  correctResolutions: number;
  accuracyRate: number;
}

export class OracleReputationService {
  private client: SuiClient;
  private keypair: Ed25519Keypair;
  private packageId: string;
  private registryId: string;
  private backendUrl: string;

  constructor(
    client: SuiClient,
    keypair: Ed25519Keypair,
    packageId: string,
    registryId: string,
    backendUrl: string = 'http://localhost:4001'
  ) {
    console.log('🔧 [ORACLE REPUTATION] Initializing OracleReputationService...');
    this.client = client;
    this.keypair = keypair;
    this.packageId = packageId;
    this.registryId = registryId;
    this.backendUrl = backendUrl;
    console.log(`   Backend URL: ${backendUrl}`);
    console.log(`   Registry ID: ${registryId || 'NOT SET'}`);
    console.log('✅ [ORACLE REPUTATION] Service initialized');
  }

  /**
   * Record a market resolution on-chain in the OracleRegistry
   */
  async recordResolutionOnChain(
    oracleReputationId: string,
    marketId: string,
    wasCorrect: boolean,
    confidence: number, // 0-1, will be converted to 0-100
    responseTimeMs: number
  ): Promise<string> {
    try {
      console.log('📝 [ORACLE REPUTATION] Recording resolution on-chain...');
      console.log(`   Oracle Reputation ID: ${oracleReputationId}`);
      console.log(`   Market ID: ${marketId}`);
      console.log(`   Was Correct: ${wasCorrect}`);
      console.log(`   Confidence: ${(confidence * 100).toFixed(2)}%`);
      console.log(`   Response Time: ${responseTimeMs}ms`);

      const tx = new Transaction();

      // Convert confidence from 0-1 to 0-100
      const confidenceInt = Math.round(confidence * 100);

      tx.moveCall({
        target: `${this.packageId}::oracle_reputation::record_resolution`,
        arguments: [
          tx.object(oracleReputationId),
          tx.pure.id(marketId),
          tx.pure.bool(wasCorrect),
          tx.pure.u64(confidenceInt),
          tx.pure.u64(responseTimeMs),
        ],
      });

      const result = await this.client.signAndExecuteTransaction({
        signer: this.keypair,
        transaction: tx,
      });

      console.log('✅ [ORACLE REPUTATION] Resolution recorded on-chain');
      console.log(`   Transaction: ${result.digest}`);

      return result.digest;
    } catch (error) {
      console.error('❌ [ORACLE REPUTATION] Error recording resolution on-chain:', error);
      throw error;
    }
  }

  /**
   * Sync oracle with backend API
   */
  async syncOracleWithBackend(oracleId: string): Promise<void> {
    try {
      if (!this.registryId) {
        console.log('⚠️  [ORACLE REPUTATION] Registry ID not set, skipping backend sync');
        return;
      }

      console.log('🔄 [ORACLE REPUTATION] Syncing oracle with backend...');
      console.log(`   Oracle ID: ${oracleId}`);

      await axios.post(
        `${this.backendUrl}/api/oracles/${oracleId}/sync-onchain`,
        { registryId: this.registryId },
        { timeout: 10000 }
      );

      console.log('✅ [ORACLE REPUTATION] Oracle synced with backend');
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error('❌ [ORACLE REPUTATION] Backend sync error:', error.response?.data || error.message);
      } else {
        console.error('❌ [ORACLE REPUTATION] Backend sync error:', error);
      }
      // Don't throw - backend sync is not critical
    }
  }

  /**
   * Submit oracle resolution opinion to backend
   */
  async submitOpinionToBackend(
    resolutionId: string,
    oracleId: string,
    oracleAddress: string,
    oracleName: string,
    vote: boolean,
    confidence: number,
    reasoning: string,
    responseTime: number
  ): Promise<void> {
    try {
      console.log('📤 [ORACLE REPUTATION] Submitting opinion to backend...');
      console.log(`   Resolution ID: ${resolutionId}`);
      console.log(`   Oracle ID: ${oracleId}`);
      console.log(`   Vote: ${vote ? 'YES' : 'NO'}`);
      console.log(`   Confidence: ${(confidence * 100).toFixed(2)}%`);

      await axios.post(
        `${this.backendUrl}/api/oracle-resolutions/${resolutionId}/submit-opinion`,
        {
          oracleId,
          oracleAddress,
          oracleName,
          vote,
          confidence: Math.round(confidence * 100),
          reasoning,
          responseTime,
        },
        { timeout: 10000 }
      );

      console.log('✅ [ORACLE REPUTATION] Opinion submitted to backend');
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error('❌ [ORACLE REPUTATION] Backend submission error:', error.response?.data || error.message);
      } else {
        console.error('❌ [ORACLE REPUTATION] Backend submission error:', error);
      }
      // Don't throw - backend submission is not critical
    }
  }

  /**
   * Update backend oracle metrics after resolution
   */
  async updateBackendMetrics(
    oracleId: string,
    correct: boolean,
    responseTime: number,
    feesEarned: number = 0
  ): Promise<void> {
    try {
      console.log('📊 [ORACLE REPUTATION] Updating backend metrics...');

      await axios.post(
        `${this.backendUrl}/api/oracles/${oracleId}/update-metrics`,
        {
          correct,
          responseTime,
          feesEarned,
        },
        { timeout: 10000 }
      );

      console.log('✅ [ORACLE REPUTATION] Backend metrics updated');
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error('❌ [ORACLE REPUTATION] Backend metrics update error:', error.response?.data || error.message);
      } else {
        console.error('❌ [ORACLE REPUTATION] Backend metrics update error:', error);
      }
      // Don't throw - backend update is not critical
    }
  }
}
