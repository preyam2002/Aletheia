/**
 * Centralized configuration for the oracle service
 * Loads and validates all environment variables with defaults
 */

export interface OracleConfig {
  // Sui blockchain configuration
  suiRpcUrl: string;
  suiWsUrl: string; // WebSocket URL (currently unused - using polling instead)
  packageId: string;

  // Oracle identity
  oraclePrivateKey: string;
  oracleCapId: string;
  oracleId?: string;
  oracleRegistryId?: string;
  oracleReputationId?: string;

  // Backend configuration
  backendUrl: string;

  // MongoDB configuration
  mongodbUri: string;

  // AI/OpenAI configuration
  openaiApiKey?: string;

  // Walrus configuration
  walrusPublisher: string;
  walrusAggregator: string;

  // Polling intervals (in milliseconds)
  pollingIntervalMs: number;
  eventPollingIntervalMs: number;
  autoResolutionIntervalMs: number;
  timestampBufferMs: number;
  marketResolvedPollingIntervalMs: number;

  // Logging configuration
  enableVerboseLogs: boolean;
  logLevel: string;
}

/**
 * Load and validate configuration from environment variables
 */
export function loadConfig(): OracleConfig {
  const config: OracleConfig = {
    // Sui blockchain configuration
    suiRpcUrl: process.env.SUI_RPC_URL || "https://fullnode.testnet.sui.io:443",
    suiWsUrl: process.env.SUI_WS_URL || "wss://fullnode.testnet.sui.io:443",
    packageId: process.env.PACKAGE_ID || "",

    // Oracle identity
    oraclePrivateKey: process.env.ORACLE_PRIVATE_KEY || "",
    oracleCapId: process.env.ORACLE_CAP_ID || "",
    oracleId: process.env.ORACLE_ID,
    oracleRegistryId: process.env.ORACLE_REGISTRY_ID,
    oracleReputationId: process.env.ORACLE_REPUTATION_ID,

    // Backend configuration
    backendUrl: process.env.BACKEND_URL || "http://localhost:4001",

    // MongoDB configuration
    mongodbUri: process.env.MONGODB_URI || "mongodb://localhost:27017/aletheia",

    // AI/OpenAI configuration
    openaiApiKey: process.env.OPENAI_API_KEY,

    // Walrus configuration
    walrusPublisher:
      process.env.WALRUS_PUBLISHER ||
      "https://publisher.walrus-testnet.walrus.space",
    walrusAggregator:
      process.env.WALRUS_AGGREGATOR ||
      "https://aggregator.walrus-testnet.walrus.space",

    // Polling intervals
    pollingIntervalMs: parseInt(process.env.POLLING_INTERVAL_MS || "5000", 10),
    eventPollingIntervalMs: parseInt(
      process.env.EVENT_POLLING_INTERVAL_MS || "10000",
      10
    ),
    autoResolutionIntervalMs: parseInt(
      process.env.AUTO_RESOLUTION_INTERVAL_MS || "30000",
      10
    ),
    timestampBufferMs: parseInt(process.env.TIMESTAMP_BUFFER_MS || "60000", 10),
    marketResolvedPollingIntervalMs: parseInt(
      process.env.MARKET_RESOLVED_POLLING_INTERVAL_MS || "10000",
      10
    ),

    // Logging configuration
    enableVerboseLogs: process.env.ENABLE_VERBOSE_LOGS === "true",
    logLevel: (process.env.LOG_LEVEL || "info").toLowerCase(),
  };

  return config;
}

/**
 * Validate required configuration values
 * Throws an error if required values are missing
 */
export function validateConfig(config: OracleConfig): void {
  if (!config.packageId) {
    throw new Error(
      "PACKAGE_ID is required but not set in environment variables"
    );
  }

  if (!config.oraclePrivateKey) {
    throw new Error(
      "ORACLE_PRIVATE_KEY is required but not set in environment variables"
    );
  }
}

// Export a singleton instance
let configInstance: OracleConfig | null = null;

/**
 * Get the configuration instance (singleton pattern)
 * Loads config on first call
 */
export function getConfig(): OracleConfig {
  if (!configInstance) {
    configInstance = loadConfig();
    validateConfig(configInstance);
  }
  return configInstance;
}
