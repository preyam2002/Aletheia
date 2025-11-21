import { SuiClient, SuiEvent } from "@mysten/sui/client";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";

const TEE_ENCLAVE_URL = process.env.TEE_ENCLAVE_URL || "http://localhost:3001";

interface PrivateMarketResolvedEvent {
  marketId: string;
  outcome: number;
  teeSignature: string;
  totalVolume: string;
  timestamp: string;
}

interface EncryptedTradeSubmittedEvent {
  marketId: string;
  user: string;
  encryptedData: number[];
  nonce: string;
  timestamp: string;
}

/**
 * Handler for private market events
 * Coordinates between on-chain events and the TEE enclave
 */
export class PrivateMarketHandler {
  private suiClient: SuiClient;
  private keypair: Ed25519Keypair;
  private packageId: string;
  private pollingIntervalMs: number;
  private isRunning: boolean = false;
  private cursor: string | null = null;

  constructor(
    suiClient: SuiClient,
    keypair: Ed25519Keypair,
    packageId: string,
    pollingIntervalMs: number = 5000
  ) {
    this.suiClient = suiClient;
    this.keypair = keypair;
    this.packageId = packageId;
    this.pollingIntervalMs = pollingIntervalMs;
  }

  async start(): Promise<void> {
    console.log("🔐 [PRIVATE MARKET] Starting private market handler...");
    this.isRunning = true;
    this.pollEvents();
  }

  async stop(): Promise<void> {
    console.log("🛑 [PRIVATE MARKET] Stopping private market handler...");
    this.isRunning = false;
  }

  private async pollEvents(): Promise<void> {
    while (this.isRunning) {
      try {
        await this.processPrivateMarketEvents();
      } catch (error) {
        console.error("❌ [PRIVATE MARKET] Error polling events:", error);
      }

      await new Promise((resolve) =>
        setTimeout(resolve, this.pollingIntervalMs)
      );
    }
  }

  private async processPrivateMarketEvents(): Promise<void> {
    // Listen for EncryptedTradeSubmitted events
    const tradeEvents = await this.suiClient.queryEvents({
      query: {
        MoveEventType: `${this.packageId}::private_market::EncryptedTradeSubmitted`,
      },
      cursor: this.cursor,
      limit: 50,
    });

    for (const event of tradeEvents.data) {
      await this.handleEncryptedTrade(event);
    }

    if (tradeEvents.hasNextPage && tradeEvents.nextCursor) {
      this.cursor = tradeEvents.nextCursor.eventSeq;
    }

    // Listen for PrivateMarketResolved events
    const resolvedEvents = await this.suiClient.queryEvents({
      query: {
        MoveEventType: `${this.packageId}::private_market::PrivateMarketResolved`,
      },
      limit: 10,
    });

    for (const event of resolvedEvents.data) {
      await this.handleMarketResolved(event);
    }
  }

  /**
   * Handle encrypted trade submission
   * Notifies TEE to process the trade
   */
  private async handleEncryptedTrade(event: SuiEvent): Promise<void> {
    const parsedJson = event.parsedJson as unknown as EncryptedTradeSubmittedEvent;

    console.log(
      `📥 [PRIVATE MARKET] Encrypted trade detected for market ${parsedJson.marketId}`
    );

    try {
      // TEE will automatically pick this up from its own event listener
      // But we can notify it for faster processing
      const response = await fetch(`${TEE_ENCLAVE_URL}/process_trade`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          market_id: parsedJson.marketId,
          user: parsedJson.user,
          encrypted_data: parsedJson.encryptedData,
          nonce: parsedJson.nonce,
          tx_digest: event.id.txDigest,
        }),
      });

      if (response.ok) {
        console.log(
          `✅ [PRIVATE MARKET] Trade forwarded to TEE for market ${parsedJson.marketId}`
        );
      } else {
        console.warn(
          `⚠️ [PRIVATE MARKET] TEE returned ${response.status} - it may process the event directly`
        );
      }
    } catch (error) {
      // TEE may be processing events directly, this is not critical
      console.log(
        `ℹ️ [PRIVATE MARKET] Could not reach TEE, assuming direct event processing`
      );
    }
  }

  /**
   * Handle private market resolution
   * Triggers winnings distribution through TEE
   */
  private async handleMarketResolved(event: SuiEvent): Promise<void> {
    const parsedJson = event.parsedJson as unknown as PrivateMarketResolvedEvent;

    console.log(
      `🎯 [PRIVATE MARKET] Market ${parsedJson.marketId} resolved with outcome ${parsedJson.outcome}`
    );

    try {
      // Notify backend to update market status
      const backendUrl = process.env.BACKEND_URL || "http://localhost:4001";
      await fetch(`${backendUrl}/api/sealed-markets/${parsedJson.marketId}/update-state`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tee-api-key": process.env.TEE_API_KEY || "",
        },
        body: JSON.stringify({
          isResolved: true,
          outcome: parsedJson.outcome,
          totalVolume: parsedJson.totalVolume,
        }),
      });

      console.log(
        `✅ [PRIVATE MARKET] Backend notified of resolution for market ${parsedJson.marketId}`
      );
    } catch (error) {
      console.error(
        `❌ [PRIVATE MARKET] Failed to notify backend of resolution:`,
        error
      );
    }
  }

  /**
   * Request market resolution from TEE
   * Called when a market reaches its resolve time
   */
  async requestResolution(marketId: string): Promise<void> {
    console.log(`🔮 [PRIVATE MARKET] Requesting resolution for market ${marketId}`);

    try {
      const response = await fetch(`${TEE_ENCLAVE_URL}/resolve/${marketId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          oracle_address: this.keypair.getPublicKey().toSuiAddress(),
        }),
      });

      if (response.ok) {
        const result = await response.json();
        console.log(
          `✅ [PRIVATE MARKET] Resolution requested, TEE signature: ${result.signature?.substring(0, 20)}...`
        );
      } else {
        const error = await response.text();
        console.error(`❌ [PRIVATE MARKET] Resolution request failed: ${error}`);
      }
    } catch (error) {
      console.error(`❌ [PRIVATE MARKET] Failed to request resolution:`, error);
    }
  }

  /**
   * Get TEE enclave health status
   */
  async checkTeeHealth(): Promise<boolean> {
    try {
      const response = await fetch(`${TEE_ENCLAVE_URL}/health`);
      return response.ok;
    } catch {
      return false;
    }
  }
}
