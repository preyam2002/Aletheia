/**
 * MongoDB connection utilities
 * Provides shared logic for checking MongoDB connection status
 */

import mongoose from "mongoose";

/**
 * MongoDB connection states (matching mongoose ConnectionStates)
 */
export enum MongoConnectionState {
  Disconnected = 0,
  Connected = 1,
  Connecting = 2,
  Disconnecting = 3,
}

/**
 * Check if MongoDB is connected
 * @returns true if connected (readyState === 1), false otherwise
 */
export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1; // Connected state
}

/**
 * Get current MongoDB connection state
 * @returns The current readyState value
 */
export function getMongoConnectionState(): MongoConnectionState {
  const readyState = mongoose.connection.readyState;
  // Ensure the value is within valid enum range
  // Convert through unknown to handle type mismatch between mongoose ConnectionStates and our enum
  if (readyState >= 0 && readyState <= 3) {
    return readyState as unknown as MongoConnectionState;
  }
  return MongoConnectionState.Disconnected;
}

/**
 * Wait for MongoDB connection to be ready
 * @param maxWaitTimeMs Maximum time to wait in milliseconds (default: 30000)
 * @throws Error if connection timeout is exceeded
 */
export async function waitForMongoConnection(
  maxWaitTimeMs: number = 30000
): Promise<void> {
  const startTime = Date.now();

  while (!isMongoConnected()) {
    if (Date.now() - startTime > maxWaitTimeMs) {
      throw new Error(
        `MongoDB connection timeout after ${maxWaitTimeMs}ms. ReadyState: ${getMongoConnectionState()}`
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

/**
 * Verify MongoDB connection and throw descriptive error if not connected
 * @throws Error with descriptive message if not connected
 */
export function verifyMongoConnection(): void {
  if (!isMongoConnected()) {
    const state = getMongoConnectionState();
    const stateNames: Record<MongoConnectionState, string> = {
      [MongoConnectionState.Disconnected]: "disconnected",
      [MongoConnectionState.Connected]: "connected",
      [MongoConnectionState.Connecting]: "connecting",
      [MongoConnectionState.Disconnecting]: "disconnecting",
    };

    throw new Error(
      `MongoDB not connected. Current state: ${state} (${stateNames[state] || "unknown"})`
    );
  }
}

/**
 * Get human-readable connection state name
 */
export function getConnectionStateName(): string {
  const state = getMongoConnectionState();
  const stateNames: Record<MongoConnectionState, string> = {
    [MongoConnectionState.Disconnected]: "disconnected",
    [MongoConnectionState.Connected]: "connected",
    [MongoConnectionState.Connecting]: "connecting",
    [MongoConnectionState.Disconnecting]: "disconnecting",
  };
  return stateNames[state] || "unknown";
}

