import { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import axios from "axios";
import { logger } from "./utils/logger";
import { GAS_COIN_ID } from "./utils/constants";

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
    backendUrl: string = "http://localhost:4001"
  ) {
    logger.verbose(
      "🔧 [ORACLE REPUTATION] Initializing OracleReputationService..."
    );
    this.client = client;
    this.keypair = keypair;
    this.packageId = packageId;
    this.registryId = registryId;
    this.backendUrl = backendUrl;
    logger.verbose(`   Backend URL: ${backendUrl}`);
    logger.verbose(`   Registry ID: ${registryId || "NOT SET"}`);
    logger.info("✅ [ORACLE REPUTATION] Service initialized");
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
      logger.verbose("📝 [ORACLE REPUTATION] Recording resolution on-chain...");
      logger.verbose(`   Oracle Reputation ID: ${oracleReputationId}`);
      logger.verbose(`   Market ID: ${marketId}`);
      logger.verbose(`   Was Correct: ${wasCorrect}`);
      logger.verbose(`   Confidence: ${(confidence * 100).toFixed(2)}%`);
      logger.verbose(`   Response Time: ${responseTimeMs}ms`);

      const tx = new Transaction();

      // Set explicit gas payment to avoid lock conflicts
      const gasCoin = await this.client.getObject({
        id: GAS_COIN_ID,
      });
      if (gasCoin.data) {
        tx.setGasPayment([
          {
            objectId: GAS_COIN_ID,
            version: gasCoin.data.version,
            digest: gasCoin.data.digest,
          },
        ]);
      }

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

      logger.info("✅ [ORACLE REPUTATION] Resolution recorded on-chain");
      logger.verbose(`   Transaction: ${result.digest}`);

      return result.digest;
    } catch (error) {
      logger.error(
        "❌ [ORACLE REPUTATION] Error recording resolution on-chain:",
        error
      );
      throw error;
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
      logger.verbose("📊 [ORACLE REPUTATION] Updating backend metrics...");

      await axios.post(
        `${this.backendUrl}/api/oracles/${oracleId}/update-metrics`,
        {
          correct,
          responseTime,
          feesEarned,
        },
        { timeout: 10000 }
      );

      logger.verbose("✅ [ORACLE REPUTATION] Backend metrics updated");
    } catch (error) {
      if (axios.isAxiosError(error)) {
        logger.error(
          "❌ [ORACLE REPUTATION] Backend metrics update error:",
          error.response?.data || error.message
        );
      } else {
        logger.error(
          "❌ [ORACLE REPUTATION] Backend metrics update error:",
          error
        );
      }
      // Don't throw - backend update is not critical
    }
  }
}
