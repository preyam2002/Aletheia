/**
 * Backend API helpers for E2E tests
 */

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:4001";
const INDEXING_DELAY_MS = parseInt(process.env.INDEXING_DELAY_MS || "8000"); // Default 8 seconds

interface MarketAPIResponse {
  marketId?: string;
  statement?: string;
  marketType?: string;
  isResolved?: boolean;
  [key: string]: unknown;
}

interface SuiEvent {
  parsedJson?: {
    market_id?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Wait for indexing to complete with retry logic
 */
export async function waitForIndexing(
  delayMs: number = INDEXING_DELAY_MS,
  _maxRetries: number = 3
): Promise<void> {
  console.log(`   ⏳ Waiting ${delayMs / 1000}s for indexing...`);
  await new Promise((resolve) => setTimeout(resolve, delayMs));
}

/**
 * Wait for trades to appear in API with retries
 */
export async function waitForTradesInAPI(
  marketId: string,
  minTrades: number = 1,
  maxRetries: number = 10,
  retryDelayMs: number = 3000
): Promise<unknown[]> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const trades = await getMarketTradesFromAPI(marketId);
      if (trades.length >= minTrades) {
        return trades;
      }
    } catch (error) {
      // Backend not available - return empty array
      if (
        error instanceof Error &&
        (error.message.includes("fetch failed") ||
          error.message.includes("ECONNREFUSED"))
      ) {
        console.log(
          `   ⚠️  Backend not available, cannot verify trades in API`
        );
        return [];
      }
      // Other errors - continue retrying
    }
    if (i < maxRetries - 1) {
      let currentCount = 0;
      try {
        const currentTrades = await getMarketTradesFromAPI(marketId);
        currentCount = currentTrades.length;
      } catch {
        // Ignore errors when checking count
      }
      console.log(
        `   ⏳ Trades not indexed yet (found ${currentCount}, need ${minTrades}), retrying in ${
          retryDelayMs / 1000
        }s... (${i + 1}/${maxRetries})`
      );
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
  }
  return [];
}

/**
 * Wait for probability history to appear in API with retries
 */
export async function waitForProbabilityHistoryInAPI(
  marketId: string,
  minSnapshots: number = 1,
  maxRetries: number = 10,
  retryDelayMs: number = 3000
): Promise<unknown[]> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const history = await getProbabilityHistoryFromAPI(marketId);
      if (history.length >= minSnapshots) {
        return history;
      }
    } catch (error) {
      // Backend not available - return empty array
      if (
        error instanceof Error &&
        (error.message.includes("fetch failed") ||
          error.message.includes("ECONNREFUSED"))
      ) {
        console.log(
          `   ⚠️  Backend not available, cannot verify probability history in API`
        );
        return [];
      }
      // Other errors - continue retrying
    }
    if (i < maxRetries - 1) {
      let currentCount = 0;
      try {
        const currentHistory = await getProbabilityHistoryFromAPI(marketId);
        currentCount = currentHistory.length;
      } catch {
        // Ignore errors when checking count
      }
      console.log(
        `   ⏳ Probability history not indexed yet (found ${currentCount}, need ${minSnapshots}), retrying in ${
          retryDelayMs / 1000
        }s... (${i + 1}/${maxRetries})`
      );
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
  }
  return [];
}

/**
 * Wait for market to appear in API with retries
 */
export async function waitForMarketInAPI(
  marketId: string,
  maxRetries: number = 5,
  retryDelayMs: number = 3000
): Promise<boolean> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const market = await getMarketFromAPI(marketId);
      if (market) {
        return true;
      }
    } catch (error) {
      // Backend not available - return false immediately
      if (
        error instanceof Error &&
        (error.message.includes("fetch failed") ||
          error.message.includes("ECONNREFUSED"))
      ) {
        console.log(
          `   ⚠️  Backend not available, cannot verify market in API`
        );
        return false;
      }
      // Other errors - continue retrying
    }
    if (i < maxRetries - 1) {
      console.log(
        `   ⏳ Market not indexed yet, retrying in ${
          retryDelayMs / 1000
        }s... (${i + 1}/${maxRetries})`
      );
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
  }
  return false;
}

/**
 * Check if backend is available
 */
export async function checkBackendHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${BACKEND_URL}/health`);
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Get market by ID from API
 */
export async function getMarketFromAPI(marketId: string): Promise<unknown> {
  const response = await fetch(`${BACKEND_URL}/api/markets/${marketId}`);
  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }
    throw new Error(`Failed to fetch market: ${response.statusText}`);
  }
  return await response.json();
}

/**
 * Get all markets from API
 */
export async function getAllMarketsFromAPI(
  category?: string
): Promise<unknown[]> {
  const url = category
    ? `${BACKEND_URL}/api/markets?category=${category}`
    : `${BACKEND_URL}/api/markets`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch markets: ${response.statusText}`);
  }
  return (await response.json()) as unknown[];
}

/**
 * Get market trades from API
 */
export async function getMarketTradesFromAPI(
  marketId: string
): Promise<unknown[]> {
  const response = await fetch(`${BACKEND_URL}/api/markets/${marketId}/trades`);
  if (!response.ok) {
    throw new Error(`Failed to fetch trades: ${response.statusText}`);
  }
  return (await response.json()) as unknown[];
}

/**
 * Get current probability from API
 */
export async function getCurrentProbabilityFromAPI(
  marketId: string
): Promise<unknown> {
  const response = await fetch(
    `${BACKEND_URL}/api/markets/${marketId}/probability/current`
  );
  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }
    throw new Error(`Failed to fetch probability: ${response.statusText}`);
  }
  return await response.json();
}

/**
 * Get probability history from API
 */
export async function getProbabilityHistoryFromAPI(
  marketId: string,
  limit: number = 100
): Promise<unknown[]> {
  const response = await fetch(
    `${BACKEND_URL}/api/markets/${marketId}/probability?limit=${limit}`
  );
  if (!response.ok) {
    throw new Error(
      `Failed to fetch probability history: ${response.statusText}`
    );
  }
  return (await response.json()) as unknown[];
}

/**
 * Get sealed markets from API
 */
export async function getSealedMarketsFromAPI(): Promise<unknown[]> {
  const response = await fetch(`${BACKEND_URL}/api/sealed-markets`);
  if (!response.ok) {
    throw new Error(`Failed to fetch sealed markets: ${response.statusText}`);
  }
  return (await response.json()) as unknown[];
}

/**
 * Get indexer status
 */
export async function getIndexerStatus(): Promise<unknown> {
  const response = await fetch(`${BACKEND_URL}/api/indexer/status`);
  if (!response.ok) {
    throw new Error(`Failed to fetch indexer status: ${response.statusText}`);
  }
  return await response.json();
}

/**
 * Get portfolio for user
 */
export async function getPortfolioFromAPI(address: string): Promise<unknown> {
  const response = await fetch(
    `${BACKEND_URL}/api/portfolio?address=${address}`
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch portfolio: ${response.statusText}`);
  }
  return await response.json();
}

/**
 * Get user analytics/stats
 */
export async function getUserAnalyticsFromAPI(
  address: string
): Promise<unknown> {
  const response = await fetch(`${BACKEND_URL}/api/analytics/user/${address}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch user analytics: ${response.statusText}`);
  }
  return await response.json();
}

/**
 * Get leaderboard
 */
export async function getLeaderboardFromAPI(
  metric: string = "profit",
  limit: number = 10
): Promise<unknown[]> {
  const response = await fetch(
    `${BACKEND_URL}/api/analytics/leaderboard?metric=${metric}&limit=${limit}`
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch leaderboard: ${response.statusText}`);
  }
  return (await response.json()) as unknown[];
}

/**
 * Get global analytics
 */
export async function getGlobalAnalyticsFromAPI(): Promise<unknown> {
  const response = await fetch(`${BACKEND_URL}/api/analytics/global`);
  if (!response.ok) {
    throw new Error(`Failed to fetch global analytics: ${response.statusText}`);
  }
  return await response.json();
}

/**
 * Get oracles
 */
export async function getOraclesFromAPI(): Promise<unknown> {
  const response = await fetch(`${BACKEND_URL}/api/oracles`);
  if (!response.ok) {
    throw new Error(`Failed to fetch oracles: ${response.statusText}`);
  }
  return await response.json();
}

/**
 * Get resolutions
 */
export async function getResolutionsFromAPI(
  limit: number = 10
): Promise<unknown[]> {
  const response = await fetch(`${BACKEND_URL}/api/resolutions?limit=${limit}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch resolutions: ${response.statusText}`);
  }
  return (await response.json()) as unknown[];
}

/**
 * Get resolution for market
 */
export async function getResolutionForMarketFromAPI(
  marketId: string
): Promise<unknown> {
  const response = await fetch(`${BACKEND_URL}/api/resolutions/${marketId}`);
  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }
    throw new Error(`Failed to fetch resolution: ${response.statusText}`);
  }
  return await response.json();
}

/**
 * Get early resolution requests for market
 */
export async function getEarlyResolutionRequestsFromAPI(
  marketId: string
): Promise<unknown> {
  const response = await fetch(
    `${BACKEND_URL}/api/markets/${marketId}/early-resolution`
  );
  if (!response.ok) {
    throw new Error(
      `Failed to fetch early resolution requests: ${response.statusText}`
    );
  }
  return await response.json();
}

/**
 * Verify market exists in API
 */
export async function verifyMarketInAPI(
  marketId: string,
  expectedStatement?: string
): Promise<boolean> {
  try {
    const market = await getMarketFromAPI(marketId);
    if (!market) {
      return false;
    }
    const marketData = market as MarketAPIResponse;
    if (expectedStatement && marketData.statement !== expectedStatement) {
      console.log(
        `   ⚠️  Statement mismatch: expected "${expectedStatement}", got "${
          marketData.statement
        }"`
      );
      return false;
    }
    return marketData.marketId === marketId;
  } catch (error) {
    // Backend not available or other error
    console.log(
      `   ⚠️  Could not verify market in API: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
    return false;
  }
}

/**
 * Verify trade exists in API
 */
export async function verifyTradeInAPI(
  marketId: string,
  trader: string,
  outcomeIndex?: number
): Promise<boolean> {
  const trades = await getMarketTradesFromAPI(marketId);
  const trade = (
    trades as Array<{ trader?: string; outcomeIndex?: number }>
  ).find(
    (t) =>
      t.trader === trader &&
      (outcomeIndex === undefined || t.outcomeIndex === outcomeIndex)
  );
  return !!trade;
}

/**
 * Verify probability in API
 */
export async function verifyProbabilityInAPI(
  marketId: string,
  minProbabilityYes?: number,
  maxProbabilityYes?: number
): Promise<boolean> {
  const prob = (await getCurrentProbabilityFromAPI(marketId)) as {
    probabilityYes?: number;
  } | null;
  if (!prob) {
    return false;
  }
  if (
    minProbabilityYes !== undefined &&
    (prob.probabilityYes || 0) < minProbabilityYes
  ) {
    return false;
  }
  if (
    maxProbabilityYes !== undefined &&
    (prob.probabilityYes || 0) > maxProbabilityYes
  ) {
    return false;
  }
  return true;
}
