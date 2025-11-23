/**
 * Simple logger utility for the oracle service
 * Can be extended to support log levels and structured logging
 */

import { getConfig } from "./config";

function shouldLogVerbose(): boolean {
  try {
    const config = getConfig();
    return config.enableVerboseLogs || config.logLevel === "debug";
  } catch {
    // If config not loaded yet, fall back to env vars
    const logLevel = (process.env.LOG_LEVEL || "info").toLowerCase();
    return process.env.ENABLE_VERBOSE_LOGS === "true" || logLevel === "debug";
  }
}

export const logger = {
  info: (message: string, ...args: unknown[]) => {
    console.log(message, ...args);
  },

  error: (message: string, ...args: unknown[]) => {
    console.error(message, ...args);
  },

  warn: (message: string, ...args: unknown[]) => {
    console.warn(message, ...args);
  },

  debug: (message: string, ...args: unknown[]) => {
    if (shouldLogVerbose()) {
      console.log(`[DEBUG] ${message}`, ...args);
    }
  },

  verbose: (message: string, ...args: unknown[]) => {
    if (shouldLogVerbose()) {
      console.log(message, ...args);
    }
  },
};
