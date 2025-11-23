import { SuiClient, SuiEvent } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { AIOracleService } from "./aiOracle";
import { ResolutionService } from "./resolution";
import { AutoDistributionService } from "./autoDistribution";
import { OracleReputationService } from "./oracleReputationService";
import { BaseEventPollingHandler } from "./utils/baseEventPollingHandler";
import { CLOCK_OBJECT_ID, GAS_COIN_ID } from "./utils/constants";
import { fetchMarketFromMongo } from "./utils/marketData";
import { getConfig } from "./utils/config";
import { logger } from "./utils/logger";

export class EarlyResolutionHandler extends BaseEventPollingHandler {
  private keypair: Ed25519Keypair;
  private aiOracle: AIOracleService;
  private resolutionService: ResolutionService;
  private autoDistribution: AutoDistributionService;
  private oracleReputationService: OracleReputationService | null;
  private oracleCapId: string;
  private backendUrl: string;

  constructor(
    client: SuiClient,
    keypair: Ed25519Keypair,
    packageId: string,
    oracleCapId: string,
    autoDistribution: AutoDistributionService,
    pollingIntervalMs: number = 5000,
    backendUrl: string = "http://localhost:4001",
    oracleReputationService: OracleReputationService | null = null
  ) {
    super(client, packageId, pollingIntervalMs);
    this.keypair = keypair;
    this.oracleCapId = oracleCapId;
    this.backendUrl = backendUrl;
    this.oracleReputationService = oracleReputationService;
    this.aiOracle = new AIOracleService(client);
    this.resolutionService = new ResolutionService(client);
    this.autoDistribution = autoDistribution;
  }

  protected getEventTypes(): string[] {
    return [
      `${this.packageId}::early_resolution::EarlyResolutionRequested`,
      `${this.packageId}::lmsr_market::ResolutionRequested`,
    ];
  }

  protected async handleEvent(
    eventType: string,
    event: SuiEvent
  ): Promise<void> {
    if (eventType.includes("EarlyResolutionRequested")) {
      await this.handleEarlyResolutionRequest(event);
    } else if (eventType.includes("ResolutionRequested")) {
      await this.handleRegularResolutionRequest(event);
    }
  }

  /**
   * Handle early resolution request event
   */
  private async handleEarlyResolutionRequest(event: SuiEvent): Promise<void> {
    try {
      const eventData = event.parsedJson as {
        market_id: string;
        requester: string;
        seal_blob_id: string;
        timestamp: string;
      };

      // Fetch market details from MongoDB
      const marketData = await fetchMarketFromMongo(eventData.market_id);

      // Step 1: Parse evidence (skip SEAL/Walrus for now)
      let decryptedEvidence: {
        statement: string;
        evidence: string;
        submitter: string;
        timestamp: number;
        earlyResolutionJustification: string;
      };

      // Check if the blob_id is actually plain JSON text (SEAL/Walrus skipped)
      try {
        // Try to parse as JSON - if it works, it's plain text evidence
        decryptedEvidence = JSON.parse(eventData.seal_blob_id);
      } catch {
        // If parsing fails, it might be a Walrus blob ID - try SEAL decryption
        // But for now, we'll skip SEAL and treat it as an error
        throw new Error(
          "Evidence must be provided as plain JSON text. SEAL/Walrus integration is currently disabled."
        );
      }

      if (!this.oracleCapId) {
        throw new Error(
          "ORACLE_CAP_ID not set - cannot submit early resolution"
        );
      }

      // Use AI oracle to verify the early resolution claim
      const marketStatement = marketData.statement;
      // Extract evidence text - use the evidence field if available, otherwise stringify the whole object
      const evidenceText =
        decryptedEvidence.evidence || JSON.stringify(decryptedEvidence);
      const verdict = await this.aiOracle.verifyClaimWithEvidence(
        marketStatement,
        "", // No blob ID needed since we have direct evidence
        eventData.market_id,
        evidenceText // Pass decrypted evidence directly
      );

      const evidenceSummary = `Early resolution based on encrypted evidence. ${verdict.reasoning}`;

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

      // Verify oracle capability object exists before using it
      try {
        const oracleCapObj = await this.client.getObject({
          id: this.oracleCapId,
          options: { showType: true },
        });
        if (!oracleCapObj.data) {
          throw new Error(
            `Oracle capability object not found: ${this.oracleCapId}`
          );
        }
      } catch {
        throw new Error(`Invalid oracle capability ID: ${this.oracleCapId}`);
      }

      // Use the winning outcome index from the verdict
      const winningOutcome = BigInt(verdict.winningOutcomeIndex);

      tx.moveCall({
        target: `${this.packageId}::early_resolution::resolve_early`,
        arguments: [
          tx.object(eventData.market_id),
          tx.object(CLOCK_OBJECT_ID), // Clock object
          tx.pure.u64(winningOutcome),
          tx.pure.string(evidenceSummary),
          tx.object(this.oracleCapId),
        ],
      });

      const result = await this.client.signAndExecuteTransaction({
        signer: this.keypair,
        transaction: tx,
      });

      logger.info(
        `✅ Market resolved early: Outcome ${verdict.winningOutcomeIndex} (${(
          verdict.confidence * 100
        ).toFixed(1)}%) - ${result.digest}`
      );

      // Record early resolution on-chain in OracleRegistry (if configured)
      const config = getConfig();
      if (this.oracleReputationService && config.oracleReputationId) {
        try {
          await this.oracleReputationService.recordResolutionOnChain(
            config.oracleReputationId,
            eventData.market_id,
            true,
            verdict.confidence,
            Date.now()
          );
        } catch {
          // Silent fail
        }
      }

      // Update backend metrics
      if (this.oracleReputationService && config.oracleId) {
        try {
          await this.oracleReputationService.updateBackendMetrics(
            config.oracleId,
            true,
            Date.now(),
            0
          );
        } catch {
          // Silent fail
        }
      }

      // Trigger automatic distribution of winnings after early resolution
      try {
        // Wait a moment for the MarketResolved event to be emitted and processed
        await new Promise((resolve) => setTimeout(resolve, 1000));

        await this.autoDistribution.distributeWinnings(eventData.market_id);
      } catch {
        // Silent fail - resolution was successful, distribution can be retried
      }
    } catch (error) {
      logger.error(
        "❌ Error handling early resolution:",
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * Handle regular resolution request event (from request_resolution)
   */
  private async handleRegularResolutionRequest(event: SuiEvent): Promise<void> {
    try {
      const eventData = event.parsedJson as {
        market_id: string;
        statement: string;
        walrus_cid: string;
      };

      // Fetch market details from MongoDB
      const marketData = await fetchMarketFromMongo(eventData.market_id);

      // Check if market is already resolved
      if (marketData.isResolved) {
        logger.verbose(
          `⏭️  Market ${eventData.market_id} is already resolved. Skipping resolution attempt.`
        );
        return;
      }

      // Use AI oracle to verify claims
      const verdict = await this.aiOracle.verifyClaimWithEvidence(
        eventData.statement,
        eventData.walrus_cid,
        eventData.market_id // Pass market ID to fetch outcome options
      );

      try {
        const txDigest = await this.resolutionService.submitResolution(
          eventData.market_id,
          verdict.winningOutcomeIndex,
          verdict.confidence
        );

        logger.info(
          `✅ Market resolved: Outcome ${verdict.winningOutcomeIndex} (${(
            verdict.confidence * 100
          ).toFixed(1)}%) - ${txDigest}`
        );
      } catch (resolutionError) {
        // Check if error is due to market already being resolved
        const errorMessage =
          resolutionError instanceof Error
            ? resolutionError.message
            : String(resolutionError);

        // Check for abort code 3 (EMarketAlreadyResolved) in various formats
        const isAlreadyResolved =
          errorMessage.includes("EMarketAlreadyResolved") ||
          errorMessage.includes("already resolved") ||
          (errorMessage.includes("MoveAbort") &&
            (errorMessage.includes(", 3)") ||
              errorMessage.includes("}, 3") ||
              /MoveAbort.*\b3\b/.test(errorMessage)));

        if (isAlreadyResolved) {
          logger.verbose(
            `⏭️  Market ${eventData.market_id} was resolved by another process. Skipping.`
          );
          return;
        }
        // Re-throw other errors
        throw resolutionError;
      }

      // Record auto-resolution on-chain in OracleRegistry (if configured)
      const config = getConfig();
      if (this.oracleReputationService && config.oracleReputationId) {
        try {
          await this.oracleReputationService.recordResolutionOnChain(
            config.oracleReputationId,
            eventData.market_id,
            true,
            verdict.confidence,
            Date.now()
          );
        } catch {
          // Silent fail
        }
      }

      // Update backend metrics
      if (this.oracleReputationService && config.oracleId) {
        try {
          await this.oracleReputationService.updateBackendMetrics(
            config.oracleId,
            true,
            Date.now(),
            0
          );
        } catch {
          // Silent fail
        }
      }

      // Trigger automatic distribution of winnings after auto-resolution
      try {
        // Wait a moment for the MarketResolved event to be emitted and processed
        await new Promise((resolve) => setTimeout(resolve, 1000));

        await this.autoDistribution.distributeWinnings(eventData.market_id);
      } catch {
        // Silent fail - resolution was successful, distribution can be retried
      }
    } catch (error) {
      logger.error(
        "❌ Error handling regular resolution:",
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * Start listening for resolution events (both early and regular) using polling
   */
  async start(): Promise<void> {
    if (!this.oracleCapId) {
      logger.error(
        "❌ ORACLE_CAP_ID not set - early resolution handler cannot start"
      );
      return;
    }

    await super.start();
  }
}
