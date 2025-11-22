import { SuiClient, SuiEvent, EventId } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { SealDecryptionService } from "./sealDecryption";
import { AIOracleService } from "./aiOracle";
import { ResolutionService } from "./resolution";
import { AutoDistributionService } from "./autoDistribution";
import { OracleReputationService } from "./oracleReputationService";
import cursorDbClient from "./mongodb/cursorDbClient";
import axios from "axios";

interface EventExecutionResult {
  cursor: EventId | null | undefined;
  hasNextPage: boolean;
}

export class EarlyResolutionHandler {
  private client: SuiClient;
  private keypair: Ed25519Keypair;
  private sealDecryption: SealDecryptionService;
  private aiOracle: AIOracleService;
  private resolutionService: ResolutionService;
  private autoDistribution: AutoDistributionService;
  private oracleReputationService: OracleReputationService | null;
  private packageId: string;
  private oracleCapId: string;
  private pollingIntervalMs: number;
  private isRunning: boolean = false;
  private pollTimeout: ReturnType<typeof setTimeout> | null = null;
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
    this.client = client;
    this.keypair = keypair;
    this.packageId = packageId;
    this.oracleCapId = oracleCapId;
    this.pollingIntervalMs = pollingIntervalMs;
    this.backendUrl = backendUrl;
    this.oracleReputationService = oracleReputationService;
    this.sealDecryption = new SealDecryptionService(keypair, client);
    this.aiOracle = new AIOracleService(client);
    this.resolutionService = new ResolutionService(client);
    this.autoDistribution = autoDistribution;
  }

  /**
   * Notify backend about early resolution (approved or rejected)
   * and trigger refund if approved
   */
  private async notifyBackendEarlyResolution(
    marketId: string,
    requester: string,
    approved: boolean,
    txDigest: string
  ): Promise<void> {
    try {
      // Get all early resolution requests for this market
      const response = await axios.get(
        `${this.backendUrl}/api/markets/${marketId}/early-resolution`,
        { timeout: 5000 }
      );

      const requests = response.data.requests || [];
      const pendingRequest = requests.find(
        (r: any) => r.requester === requester && r.status === "pending"
      );

      if (!pendingRequest) {
        return;
      }

      // Update request status
      await axios.patch(
        `${this.backendUrl}/api/early-resolutions/${pendingRequest._id}`,
        {
          status: approved ? "approved" : "rejected",
          refundTxDigest: approved ? txDigest : undefined,
          reviewedBy: this.keypair.getPublicKey().toSuiAddress(),
          resolvedAt: new Date(),
        },
        { timeout: 5000 }
      );
    } catch (error) {
      // Silent fail - backend notification is not critical
    }
  }

  /**
   * Handle early resolution request event
   */
  async handleEarlyResolutionRequest(event: SuiEvent) {
    try {
      const eventData = event.parsedJson as {
        market_id: string;
        requester: string;
        seal_blob_id: string;
        timestamp: string;
      };

      // Fetch market details
      const marketObject = await this.client.getObject({
        id: eventData.market_id,
        options: { showContent: true },
      });

      if (!marketObject.data || !("content" in marketObject.data)) {
        throw new Error("Market not found");
      }

      const marketContent = marketObject.data.content as {
        fields: Record<string, unknown>;
      };
      const fields = marketContent.fields;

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
      } catch (parseError) {
        // If parsing fails, it might be a Walrus blob ID - try SEAL decryption
        // But for now, we'll skip SEAL and treat it as an error
        throw new Error(
          "Evidence must be provided as plain JSON text. SEAL/Walrus integration is currently disabled."
        );
      }

      // Step 2: Verify if we can resolve early
      // console.log("🔍 [STEP 2] Verifying if early resolution is possible...");
      // const verifyStart = Date.now();
      // const canResolve = this.sealDecryption.canResolveEarly(
      //   decryptedEvidence,
      //   statement
      // );
      // const verifyTime = Date.now() - verifyStart;
      // console.log(`   ✅ Verification completed in ${verifyTime}ms`);
      // console.log(`   Can resolve early: ${canResolve}`);

      if (!this.oracleCapId) {
        throw new Error(
          "ORACLE_CAP_ID not set - cannot submit early resolution"
        );
      }

      const verdict = {
        winningOutcomeIndex: 0, // TODO: Replace with actual AI-based resolution
        confidence: 1.0,
        reasoning: "Test reasoning",
      };

      const evidenceSummary = `Early resolution based on encrypted evidence. ${verdict.reasoning}`;

      const tx = new Transaction();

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
      } catch (error) {
        throw new Error(`Invalid oracle capability ID: ${this.oracleCapId}`);
      }

      // Use the winning outcome index from the verdict
      const winningOutcome = BigInt(verdict.winningOutcomeIndex);

      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";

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

      console.log(
        `✅ Market resolved early: Outcome ${verdict.winningOutcomeIndex} (${(
          verdict.confidence * 100
        ).toFixed(1)}%) - ${result.digest}`
      );

      // Record early resolution on-chain in OracleRegistry (if configured)
      if (this.oracleReputationService && process.env.ORACLE_REPUTATION_ID) {
        try {
          await this.oracleReputationService.recordResolutionOnChain(
            process.env.ORACLE_REPUTATION_ID,
            eventData.market_id,
            true,
            verdict.confidence,
            Date.now()
          );
        } catch (reputationError) {
          // Silent fail
        }
      }

      // Update backend metrics
      if (this.oracleReputationService && process.env.ORACLE_ID) {
        try {
          await this.oracleReputationService.updateBackendMetrics(
            process.env.ORACLE_ID,
            true,
            Date.now(),
            0
          );
        } catch (backendError) {
          // Silent fail
        }
      }

      // Trigger automatic distribution of winnings after early resolution
      try {
        // Wait a moment for the MarketResolved event to be emitted and processed
        await new Promise((resolve) => setTimeout(resolve, 1000));

        await this.autoDistribution.distributeWinnings(eventData.market_id);
      } catch (distError) {
        // Silent fail - resolution was successful, distribution can be retried
      }
    } catch (error) {
      console.error(
        "❌ Error handling early resolution:",
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * Handle regular resolution request event (from request_resolution)
   */
  async handleRegularResolutionRequest(event: SuiEvent) {
    try {
      const eventData = event.parsedJson as {
        market_id: string;
        statement: string;
        walrus_cid: string;
      };

      // Fetch market details
      const marketObject = await this.client.getObject({
        id: eventData.market_id,
        options: { showContent: true },
      });

      if (!marketObject.data || !("content" in marketObject.data)) {
        throw new Error("Market not found");
      }

      // Check if market is already resolved
      const marketContent = marketObject.data.content as {
        fields: Record<string, unknown>;
      };
      const fields = marketContent.fields;
      const isResolved = fields.is_resolved as boolean;

      if (isResolved) {
        console.log(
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

        console.log(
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
        if (
          errorMessage.includes("EMarketAlreadyResolved") ||
          errorMessage.includes("already resolved")
        ) {
          console.log(
            `⏭️  Market ${eventData.market_id} was resolved by another process. Skipping.`
          );
          return;
        }
        // Re-throw other errors
        throw resolutionError;
      }

      // Record auto-resolution on-chain in OracleRegistry (if configured)
      if (this.oracleReputationService && process.env.ORACLE_REPUTATION_ID) {
        try {
          await this.oracleReputationService.recordResolutionOnChain(
            process.env.ORACLE_REPUTATION_ID,
            eventData.market_id,
            true,
            verdict.confidence,
            Date.now()
          );
        } catch (reputationError) {
          // Silent fail
        }
      }

      // Update backend metrics
      if (this.oracleReputationService && process.env.ORACLE_ID) {
        try {
          await this.oracleReputationService.updateBackendMetrics(
            process.env.ORACLE_ID,
            true,
            Date.now(),
            0
          );
        } catch (backendError) {
          // Silent fail
        }
      }

      // Trigger automatic distribution of winnings after auto-resolution
      try {
        // Wait a moment for the MarketResolved event to be emitted and processed
        await new Promise((resolve) => setTimeout(resolve, 1000));

        await this.autoDistribution.distributeWinnings(eventData.market_id);
      } catch (distError) {
        // Silent fail - resolution was successful, distribution can be retried
      }
    } catch (error) {
      console.error(
        "❌ Error handling regular resolution:",
        error instanceof Error ? error.message : error
      );
    }
  }

  private async executeEventJob(
    eventType: string,
    cursor: EventId | null | undefined
  ): Promise<EventExecutionResult> {
    try {
      const { data, hasNextPage, nextCursor } = await this.client.queryEvents({
        query: {
          MoveEventType: eventType,
        },
        cursor: cursor || undefined,
        order: "ascending",
        limit: 50, // Process up to 50 events per poll
      });

      if (data.length > 0) {
        // Process events in sequence
        for (const event of data) {
          if (eventType.includes("EarlyResolutionRequested")) {
            await this.handleEarlyResolutionRequest(event);
          } else if (eventType.includes("ResolutionRequested")) {
            await this.handleRegularResolutionRequest(event);
          }
        }

        if (nextCursor) {
          await cursorDbClient.saveLatestCursor(eventType, nextCursor);
        }

        return {
          cursor: nextCursor,
          hasNextPage: hasNextPage || false,
        };
      }

      // No events found - return silently
      return {
        cursor: cursor,
        hasNextPage: hasNextPage || false,
      };
    } catch (error) {
      console.error(
        `❌ Error executing event job:`,
        error instanceof Error ? error.message : error
      );
      return {
        cursor: cursor,
        hasNextPage: false,
      };
    }
  }

  private async runEventJob(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      // Poll for both early resolution and regular resolution events
      const earlyEventType = `${this.packageId}::early_resolution::EarlyResolutionRequested`;
      const regularEventType = `${this.packageId}::lmsr_market::ResolutionRequested`;

      const earlyCursor = await cursorDbClient.getLatestCursor(earlyEventType);
      const earlyResult = await this.executeEventJob(
        earlyEventType,
        earlyCursor
      );

      const regularCursor = await cursorDbClient.getLatestCursor(
        regularEventType
      );
      const regularResult = await this.executeEventJob(
        regularEventType,
        regularCursor
      );

      // Schedule next poll - use shorter delay if either has more pages
      const hasMorePages = earlyResult.hasNextPage || regularResult.hasNextPage;
      const delay = hasMorePages ? 0 : this.pollingIntervalMs;

      this.pollTimeout = global.setTimeout(() => {
        this.runEventJob();
      }, delay);
    } catch (error) {
      console.error(
        "❌ Error in resolution event job:",
        error instanceof Error ? error.message : error
      );
      // Retry after polling interval even on error
      this.pollTimeout = global.setTimeout(() => {
        this.runEventJob();
      }, this.pollingIntervalMs);
    }
  }

  /**
   * Start listening for resolution events (both early and regular) using polling
   */
  async start() {
    if (this.isRunning) {
      return;
    }

    if (!this.oracleCapId) {
      console.error(
        "❌ ORACLE_CAP_ID not set - early resolution handler cannot start"
      );
      return;
    }

    this.isRunning = true;
    this.runEventJob();
  }

  /**
   * Stop listening for resolution events
   */
  async stop() {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;

    if (this.pollTimeout) {
      clearTimeout(this.pollTimeout);
      this.pollTimeout = null;
    }
  }
}
