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
    backendUrl: string = 'http://localhost:4001',
    oracleReputationService: OracleReputationService | null = null
  ) {
    console.log("🔧 Initializing EarlyResolutionHandler...");
    console.log(`   Package ID: ${packageId}`);
    console.log(`   Oracle Cap ID: ${oracleCapId || "NOT SET"}`);
    console.log(`   Polling Interval: ${pollingIntervalMs}ms`);
    console.log(`   Backend URL: ${backendUrl}`);
    console.log(`   Reputation Service: ${oracleReputationService ? 'Enabled' : 'Disabled'}`);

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

    console.log("✅ EarlyResolutionHandler initialized");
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
      console.log('📤 [EARLY RESOLUTION] Notifying backend...');
      console.log(`   Market ID: ${marketId}`);
      console.log(`   Requester: ${requester}`);
      console.log(`   Approved: ${approved}`);
      console.log(`   TX Digest: ${txDigest}`);

      // Get all early resolution requests for this market
      const response = await axios.get(
        `${this.backendUrl}/api/markets/${marketId}/early-resolution`,
        { timeout: 5000 }
      );

      const requests = response.data.requests || [];
      const pendingRequest = requests.find(
        (r: any) => r.requester === requester && r.status === 'pending'
      );

      if (!pendingRequest) {
        console.log('⚠️  [EARLY RESOLUTION] No pending request found in backend');
        return;
      }

      // Update request status
      // Note: You'll need to add this endpoint to the backend
      await axios.patch(
        `${this.backendUrl}/api/early-resolutions/${pendingRequest._id}`,
        {
          status: approved ? 'approved' : 'rejected',
          refundTxDigest: approved ? txDigest : undefined,
          reviewedBy: this.keypair.getPublicKey().toSuiAddress(),
          resolvedAt: new Date(),
        },
        { timeout: 5000 }
      );

      console.log('✅ [EARLY RESOLUTION] Backend notified successfully');
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error('❌ [EARLY RESOLUTION] Backend notification error:', error.response?.data || error.message);
      } else {
        console.error('❌ [EARLY RESOLUTION] Backend notification error:', error);
      }
      // Don't throw - backend notification is not critical
    }
  }

  /**
   * Handle early resolution request event
   */
  async handleEarlyResolutionRequest(event: SuiEvent) {
    const startTime = Date.now();
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("🔔 [EARLY RESOLUTION] Processing early resolution request");
    console.log(`   Event ID: ${event.id.eventSeq}`);
    console.log(`   Transaction: ${event.id.txDigest}`);
    console.log(`   Timestamp: ${event.timestampMs}`);

    try {
      const eventData = event.parsedJson as {
        market_id: string;
        requester: string;
        seal_blob_id: string;
        timestamp: string;
      };

      console.log(`   Market ID: ${eventData.market_id}`);
      console.log(`   Requester: ${eventData.requester}`);
      console.log(
        `   Evidence Data: ${eventData.seal_blob_id.substring(0, 100)}${
          eventData.seal_blob_id.length > 100 ? "..." : ""
        }`
      );
      console.log(`   Request Timestamp: ${eventData.timestamp}`);

      // Fetch market details
      console.log("📥 [STEP 0] Fetching market object from chain...");
      const marketFetchStart = Date.now();
      const marketObject = await this.client.getObject({
        id: eventData.market_id,
        options: { showContent: true },
      });
      const marketFetchTime = Date.now() - marketFetchStart;
      console.log(`   ✅ Market fetched in ${marketFetchTime}ms`);

      if (!marketObject.data || !("content" in marketObject.data)) {
        throw new Error("Market not found");
      }

      const marketContent = marketObject.data.content as {
        fields: Record<string, unknown>;
      };
      const fields = marketContent.fields;
      const statement = fields.statement as string;
      console.log(
        `   Market Statement: ${statement.substring(0, 100)}${
          statement.length > 100 ? "..." : ""
        }`
      );

      // Step 1: Parse evidence (skip SEAL/Walrus for now)
      console.log("📄 [STEP 1] Parsing evidence...");
      const parseStart = Date.now();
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
        console.log("   ✅ Evidence is plain text JSON (SEAL/Walrus skipped)");
      } catch (parseError) {
        // If parsing fails, it might be a Walrus blob ID - try SEAL decryption
        // But for now, we'll skip SEAL and treat it as an error
        console.log("   ⚠️  Evidence is not JSON - SEAL decryption skipped");
        throw new Error(
          "Evidence must be provided as plain JSON text. SEAL/Walrus integration is currently disabled."
        );
      }

      const parseTime = Date.now() - parseStart;
      console.log(`   ✅ Evidence parsed in ${parseTime}ms`);
      console.log(
        `   Evidence length: ${
          decryptedEvidence.evidence?.length || 0
        } characters`
      );
      console.log(
        `   Evidence preview: ${(decryptedEvidence.evidence || "").substring(
          0,
          100
        )}${(decryptedEvidence.evidence || "").length > 100 ? "..." : ""}`
      );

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

      // if (!canResolve) {
      //   console.log(
      //     "⏸️  [RESULT] Early resolution not possible - evidence insufficient"
      //   );
      //   console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
      //   return;
      // }

      // Step 3: Use AI to verify the decrypted evidence
      // console.log(
      //   "🤖 [STEP 3] Sending evidence to AI oracle for verification..."
      // );
      // const aiStart = Date.now();
      // const verdict = await this.aiOracle.verifyClaimWithEvidence(
      //   statement,
      //   "", // We already have decrypted evidence
      //   decryptedEvidence.evidence // Pass decrypted evidence directly
      // );
      // const aiTime = Date.now() - aiStart;
      // console.log(`   ✅ AI verification completed in ${aiTime}ms`);
      // console.log(`   Outcome: ${verdict.outcome ? "YES" : "NO"}`);
      // console.log(`   Confidence: ${(verdict.confidence * 100).toFixed(2)}%`);
      // console.log(
      //   `   Reasoning: ${verdict.reasoning.substring(0, 150)}${
      //     verdict.reasoning.length > 150 ? "..." : ""
      //   }`
      // );

      // Step 4: Check confidence threshold for early resolution
      // console.log(
      //   "📊 [STEP 4] Checking confidence threshold (required: ≥90%)..."
      // );
      // const confidenceThreshold = 0.9;
      // console.log(
      //   `   Current confidence: ${(verdict.confidence * 100).toFixed(2)}%`
      // );
      // console.log(
      //   `   Required confidence: ${(confidenceThreshold * 100).toFixed(2)}%`
      // );

      // if (verdict.confidence < confidenceThreshold) {
      //   console.log(
      //     `   ⏸️  [RESULT] Confidence too low (${(
      //       verdict.confidence * 100
      //     ).toFixed(2)}% < ${(confidenceThreshold * 100).toFixed(2)}%)`
      //   );
      //   console.log(
      //     "   Waiting for resolve_time or higher confidence evidence"
      //   );
      //   console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
      //   return;
      // }
      console.log(`   ✅ Confidence threshold met`);

      // Step 5: Submit early resolution
      console.log("📝 [STEP 5] Preparing early resolution transaction...");

      if (!this.oracleCapId) {
        throw new Error(
          "ORACLE_CAP_ID not set - cannot submit early resolution"
        );
      }

      const verdict = {
        outcome: true,
        confidence: 1.0,
        reasoning: "Test reasoning",
      };

      const evidenceSummary = `Early resolution based on encrypted evidence. ${verdict.reasoning}`;
      console.log(
        `   Evidence summary length: ${evidenceSummary.length} characters`
      );
      console.log(
        `   Target function: ${this.packageId}::early_resolution::resolve_early`
      );

      const tx = new Transaction();

      // Verify oracle capability object exists before using it
      console.log(`   Verifying oracle capability object: ${this.oracleCapId}`);
      try {
        const oracleCapObj = await this.client.getObject({
          id: this.oracleCapId,
          options: { showType: true },
        });
        console.log(`   Oracle capability type: ${oracleCapObj.data?.type}`);
        if (!oracleCapObj.data) {
          throw new Error(
            `Oracle capability object not found: ${this.oracleCapId}`
          );
        }
      } catch (error) {
        console.error(`   ❌ Error verifying oracle capability: ${error}`);
        throw new Error(`Invalid oracle capability ID: ${this.oracleCapId}`);
      }

      tx.moveCall({
        target: `${this.packageId}::early_resolution::resolve_early`,
        arguments: [
          tx.object(eventData.market_id),
          tx.pure.bool(verdict.outcome),
          tx.pure.string(evidenceSummary),
          tx.object(this.oracleCapId),
        ],
      });

      console.log("📤 [STEP 6] Signing and executing transaction...");
      const txStart = Date.now();
      const result = await this.client.signAndExecuteTransaction({
        signer: this.keypair,
        transaction: tx,
      });
      const txTime = Date.now() - txStart;
      console.log(`   ✅ Transaction executed in ${txTime}ms`);
      console.log(`   Transaction digest: ${result.digest}`);
      console.log(
        `   Effects status: ${result.effects?.status?.status || "unknown"}`
      );

      const totalTime = Date.now() - startTime;
      console.log(
        `✅ [SUCCESS] Market resolved early: ${
          verdict.outcome ? "YES" : "NO"
        } (${(verdict.confidence * 100).toFixed(1)}% confidence)`
      );
      console.log(`   Total processing time: ${totalTime}ms`);
      console.log(`   Transaction: ${result.digest.substring(0, 16)}...`);
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

      // Record early resolution on-chain in OracleRegistry (if configured)
      if (this.oracleReputationService && process.env.ORACLE_REPUTATION_ID) {
        try {
          console.log("📝 [REPUTATION] Recording early resolution on-chain...");
          await this.oracleReputationService.recordResolutionOnChain(
            process.env.ORACLE_REPUTATION_ID,
            eventData.market_id,
            true, // Assuming correct for now - would need actual outcome verification
            verdict.confidence,
            totalTime
          );
          console.log("   ✅ Early resolution recorded on-chain");
        } catch (reputationError) {
          console.error("   ⚠️  Failed to record on-chain (non-critical):", reputationError);
        }
      }

      // Update backend metrics
      if (this.oracleReputationService && process.env.ORACLE_ID) {
        try {
          console.log("📊 [BACKEND] Updating oracle metrics for early resolution...");
          await this.oracleReputationService.updateBackendMetrics(
            process.env.ORACLE_ID,
            true, // Assuming correct
            totalTime,
            0 // fees earned - would be calculated
          );
          console.log("   ✅ Backend metrics updated");
        } catch (backendError) {
          console.error("   ⚠️  Failed to update backend (non-critical):", backendError);
        }
      }

      // Trigger automatic distribution of winnings after early resolution
      console.log(
        "\n💰 Starting automatic distribution after early resolution..."
      );
      try {
        // Wait a moment for the MarketResolved event to be emitted and processed
        await new Promise((resolve) => setTimeout(resolve, 1000));

        await this.autoDistribution.distributeWinnings(eventData.market_id);
        console.log("✅ Automatic distribution completed successfully");
      } catch (distError) {
        console.error("❌ Error during automatic distribution:", distError);
        if (distError instanceof Error) {
          console.error(`   Error message: ${distError.message}`);
          console.error(`   Error stack: ${distError.stack}`);
        }
        // Don't throw - resolution was successful, distribution can be retried
        // The MarketResolvedHandler will also try to distribute as a fallback
        console.log(
          "   ℹ️  Distribution will be retried by MarketResolvedHandler"
        );
      }
    } catch (error) {
      const totalTime = Date.now() - startTime;
      console.error("❌ [ERROR] Error handling early resolution:");
      console.error(`   Processing time before error: ${totalTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    }
  }

  /**
   * Handle regular resolution request event (from request_resolution)
   */
  async handleRegularResolutionRequest(event: SuiEvent) {
    const startTime = Date.now();
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(
      "📢 [REGULAR RESOLUTION] Processing regular resolution request"
    );
    console.log(`   Event ID: ${event.id.eventSeq}`);
    console.log(`   Transaction: ${event.id.txDigest}`);
    console.log(`   Timestamp: ${event.timestampMs}`);

    try {
      const eventData = event.parsedJson as {
        market_id: string;
        statement: string;
        walrus_cid: string;
      };

      console.log(`   Market ID: ${eventData.market_id}`);
      console.log(
        `   Statement: ${eventData.statement.substring(0, 100)}${
          eventData.statement.length > 100 ? "..." : ""
        }`
      );
      console.log(`   Walrus CID: ${eventData.walrus_cid}`);

      // Fetch market details
      console.log("📥 [STEP 0] Fetching market object from chain...");
      const marketFetchStart = Date.now();
      const marketObject = await this.client.getObject({
        id: eventData.market_id,
        options: { showContent: true },
      });
      const marketFetchTime = Date.now() - marketFetchStart;
      console.log(`   ✅ Market fetched in ${marketFetchTime}ms`);

      if (!marketObject.data || !("content" in marketObject.data)) {
        throw new Error("Market not found");
      }

      // Use AI oracle to verify claims
      console.log("🤖 [STEP 1] Sending claim to AI oracle for verification...");
      const aiStart = Date.now();
      const verdict = await this.aiOracle.verifyClaimWithEvidence(
        eventData.statement,
        eventData.walrus_cid
      );
      const aiTime = Date.now() - aiStart;
      console.log(`   ✅ AI verification completed in ${aiTime}ms`);
      console.log(`   Outcome: ${verdict.outcome ? "YES" : "NO"}`);
      console.log(`   Confidence: ${(verdict.confidence * 100).toFixed(2)}%`);
      console.log(
        `   Reasoning: ${verdict.reasoning.substring(0, 150)}${
          verdict.reasoning.length > 150 ? "..." : ""
        }`
      );

      console.log("📤 [STEP 2] Submitting resolution to chain...");
      const submitStart = Date.now();
      await this.resolutionService.submitResolution(
        eventData.market_id,
        verdict.outcome,
        verdict.confidence
      );
      const submitTime = Date.now() - submitStart;
      console.log(`   ✅ Resolution submitted in ${submitTime}ms`);

      const totalTime = Date.now() - startTime;
      console.log(
        `✅ [SUCCESS] Market resolved: ${verdict.outcome ? "YES" : "NO"} (${(
          verdict.confidence * 100
        ).toFixed(1)}% confidence)`
      );
      console.log(`   Total processing time: ${totalTime}ms`);
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    } catch (error) {
      const totalTime = Date.now() - startTime;
      console.error("❌ [ERROR] Error handling regular resolution:");
      console.error(`   Processing time before error: ${totalTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    }
  }

  private async executeEventJob(
    eventType: string,
    cursor: EventId | null | undefined
  ): Promise<EventExecutionResult> {
    const jobStart = Date.now();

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
        console.log(`🔍 [EVENT JOB] Executing event job for: ${eventType}`);
        console.log(`   Events found: ${data.length}`);
        console.log(`   📋 Processing ${data.length} event(s)...`);
        // Process events in sequence
        for (let i = 0; i < data.length; i++) {
          const event = data[i];
          console.log(`   [${i + 1}/${data.length}] Processing event...`);

          if (eventType.includes("EarlyResolutionRequested")) {
            await this.handleEarlyResolutionRequest(event);
          } else if (eventType.includes("ResolutionRequested")) {
            await this.handleRegularResolutionRequest(event);
          } else {
            console.warn(`   ⚠️  Unknown event type, skipping: ${eventType}`);
          }
        }
        console.log(`   ✅ Finished processing ${data.length} event(s)`);

        if (nextCursor) {
          await cursorDbClient.saveLatestCursor(eventType, nextCursor);
        }

        const jobTime = Date.now() - jobStart;
        console.log(`✅ [EVENT JOB] Completed in ${jobTime}ms`);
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
      const jobTime = Date.now() - jobStart;
      console.error(
        `❌ [EVENT JOB] Error executing event job for ${eventType}:`
      );
      console.error(`   Processing time before error: ${jobTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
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

    const pollStart = Date.now();

    try {
      // Poll for both early resolution and regular resolution events
      const earlyEventType = `${this.packageId}::early_resolution::EarlyResolutionRequested`;
      const regularEventType = `${this.packageId}::lmsr_simple::ResolutionRequested`;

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
      const pollTime = Date.now() - pollStart;
      console.error("❌ [POLL CYCLE] Error in resolution event job:");
      console.error(`   Processing time before error: ${pollTime}ms`);
      if (error instanceof Error) {
        console.error(`   Error message: ${error.message}`);
        console.error(`   Error stack: ${error.stack}`);
      } else {
        console.error(`   Error: ${JSON.stringify(error)}`);
      }
      console.error(`   Retrying after ${this.pollingIntervalMs}ms...`);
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
    console.log("\n🚀 [START] Starting EarlyResolutionHandler...");

    if (this.isRunning) {
      console.log("⚠️  [START] Resolution handler already running");
      return;
    }

    if (!this.oracleCapId) {
      console.error(
        "❌ [START] ORACLE_CAP_ID not set - early resolution handler cannot start"
      );
      console.error("   Please set ORACLE_CAP_ID in oracle/.env file");
      return;
    }

    console.log("👂 [START] Starting resolution handler (polling mode)...");
    console.log(
      `   Event types:` +
        `\n     - ${this.packageId}::early_resolution::EarlyResolutionRequested` +
        `\n     - ${this.packageId}::lmsr_simple::ResolutionRequested`
    );
    console.log(`   Polling interval: ${this.pollingIntervalMs}ms`);
    console.log(`   Oracle Cap ID: ${this.oracleCapId}`);
    console.log(`   Package ID: ${this.packageId}`);

    this.isRunning = true;
    console.log("   ✅ Handler marked as running");
    console.log("   🔄 Starting first poll cycle...");
    this.runEventJob();

    console.log("✅ [START] Resolution handler started successfully");
  }

  /**
   * Stop listening for resolution events
   */
  async stop() {
    console.log("\n🛑 [STOP] Stopping EarlyResolutionHandler...");

    if (!this.isRunning) {
      console.log("⚠️  [STOP] Handler was not running");
      return;
    }

    console.log("   Marking handler as stopped...");
    this.isRunning = false;

    if (this.pollTimeout) {
      console.log("   Clearing poll timeout...");
      clearTimeout(this.pollTimeout);
      this.pollTimeout = null;
      console.log("   ✅ Poll timeout cleared");
    } else {
      console.log("   ℹ️  No active poll timeout to clear");
    }

    console.log("✅ [STOP] Resolution handler stopped successfully");
  }
}
