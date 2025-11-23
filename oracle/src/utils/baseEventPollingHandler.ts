import { SuiClient, SuiEvent, EventId } from "@mysten/sui/client";
import cursorDbClient from "../mongodb/cursorDbClient";
import { logger } from "./logger";

export interface EventExecutionResult {
  cursor: EventId | null | undefined;
  hasNextPage: boolean;
}

export interface EventHandler {
  (event: SuiEvent): Promise<void>;
}

/**
 * Base class for event polling handlers
 * Handles common polling logic for single or multiple event types
 */
export abstract class BaseEventPollingHandler {
  protected client: SuiClient;
  protected packageId: string;
  protected pollingIntervalMs: number;
  protected isRunning: boolean = false;
  protected pollTimeout: ReturnType<typeof setTimeout> | null = null;

  /**
   * Get the running state (exposed for testing)
   */
  public getIsRunning(): boolean {
    return this.isRunning;
  }

  constructor(client: SuiClient, packageId: string, pollingIntervalMs: number) {
    this.client = client;
    this.packageId = packageId;
    this.pollingIntervalMs = pollingIntervalMs;
  }

  /**
   * Get the event types to poll for
   * Subclasses can return a single event type or multiple
   */
  protected abstract getEventTypes(): string[];

  /**
   * Handle a specific event
   * Subclasses implement this to process events
   */
  protected abstract handleEvent(
    eventType: string,
    event: SuiEvent
  ): Promise<void>;

  /**
   * Execute event job for a single event type
   */
  protected async executeEventJob(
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
          await this.handleEvent(eventType, event);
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
      logger.error(
        `❌ Error executing event job for ${eventType}:`,
        error instanceof Error ? error.message : error
      );
      return {
        cursor: cursor,
        hasNextPage: false,
      };
    }
  }

  /**
   * Run the polling job
   * Handles both single and multiple event types
   */
  protected async runEventJob(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      const eventTypes = this.getEventTypes();
      const results: EventExecutionResult[] = [];

      // Poll for all event types
      for (const eventType of eventTypes) {
        const cursor = await cursorDbClient.getLatestCursor(eventType);
        const result = await this.executeEventJob(eventType, cursor);
        results.push(result);
      }

      // Schedule next poll - use shorter delay if any has more pages
      const hasMorePages = results.some((r) => r.hasNextPage);
      const delay = hasMorePages ? 0 : this.pollingIntervalMs;

      this.pollTimeout = global.setTimeout(() => {
        this.runEventJob();
      }, delay);
    } catch (error) {
      logger.error(
        "❌ Error in event polling job:",
        error instanceof Error ? error.message : error
      );
      // Retry after polling interval even on error
      this.pollTimeout = global.setTimeout(() => {
        this.runEventJob();
      }, this.pollingIntervalMs);
    }
  }

  /**
   * Start the event polling handler
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;
    this.runEventJob();
  }

  /**
   * Stop the event polling handler
   */
  async stop(): Promise<void> {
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
