import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Extract user-friendly error message from Sui transaction errors
 * Handles various error formats from @mysten/dapp-kit and Sui SDK
 */
export function extractTransactionError(error: unknown): string {
  if (!error) {
    return "Transaction failed: Unknown error";
  }

  // Handle Error objects
  if (error instanceof Error) {
    const message = error.message || "";
    
    // Check for common Sui error patterns
    if (message.includes("User rejected")) {
      return "Transaction rejected by user";
    }
    
    if (message.includes("insufficient gas")) {
      return "Insufficient gas. Please ensure you have enough SUI for gas fees";
    }
    
    if (message.includes("insufficient funds")) {
      return "Insufficient funds. Please ensure you have enough SUI";
    }
    
    if (message.includes("MoveAbort")) {
      // Try to extract the abort code and module
      const abortMatch = message.match(/MoveAbort\((\d+)\)/);
      if (abortMatch) {
        return `Transaction failed: Move abort code ${abortMatch[1]}`;
      }
      return "Transaction failed: Move abort";
    }
    
    if (message.includes("ENotWinner") || message.includes("NotWinner")) {
      return "You don't have any winning shares to redeem";
    }
    
    if (message.includes("EAlreadyResolved") || message.includes("AlreadyResolved")) {
      return "Market is already resolved";
    }
    
    if (message.includes("ENotClosed") || message.includes("NotClosed")) {
      return "Market is not closed yet";
    }
    
    if (message.includes("ENotResolved") || message.includes("NotResolved")) {
      return "Market is not resolved yet";
    }
    
    if (message.includes("EInsufficientLiquidity") || message.includes("InsufficientLiquidity")) {
      return "Insufficient liquidity in the market";
    }
    
    if (message.includes("EInvalidAmount") || message.includes("InvalidAmount")) {
      return "Invalid amount specified";
    }
    
    // Check for JSON error responses
    try {
      const jsonMatch = message.match(/\{.*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.message) {
          return parsed.message;
        }
        if (parsed.error) {
          return parsed.error;
        }
      }
    } catch {
      // Not JSON, continue
    }
    
    // Return the original message if it's meaningful
    if (message.length > 0 && message.length < 200) {
      return message;
    }
    
    return "Transaction failed: " + message.substring(0, 100);
  }

  // Handle string errors
  if (typeof error === "string") {
    return error;
  }

  // Handle objects with message property
  if (typeof error === "object" && error !== null) {
    const errorObj = error as Record<string, unknown>;
    
    if (typeof errorObj.message === "string") {
      return extractTransactionError(new Error(errorObj.message));
    }
    
    if (typeof errorObj.error === "string") {
      return extractTransactionError(new Error(errorObj.error));
    }
    
    if (typeof errorObj.cause === "string") {
      return extractTransactionError(new Error(errorObj.cause));
    }
    
    // Try to stringify if it's a simple object
    try {
      const stringified = JSON.stringify(error);
      if (stringified.length < 200) {
        return "Transaction failed: " + stringified;
      }
    } catch {
      // Can't stringify
    }
  }

  return "Transaction failed: Unknown error occurred";
}

/**
 * Extract detailed error information for debugging
 * Returns the full error details as a formatted string
 */
export function extractDetailedError(error: unknown): string {
  if (!error) {
    return "No error details available";
  }

  // Handle Error objects with stack traces
  if (error instanceof Error) {
    const parts: string[] = [];
    
    if (error.name) {
      parts.push(`Error Type: ${error.name}`);
    }
    
    if (error.message) {
      parts.push(`Message: ${error.message}`);
    }
    
    // Include stack trace if available
    if (error.stack) {
      parts.push(`\nStack Trace:\n${error.stack}`);
    }
    
    // Include cause if available
    if (error.cause) {
      parts.push(`\nCause: ${JSON.stringify(error.cause, null, 2)}`);
    }
    
    return parts.join("\n");
  }

  // Handle string errors
  if (typeof error === "string") {
    return error;
  }

  // Handle objects - try to stringify with formatting
  if (typeof error === "object" && error !== null) {
    try {
      return JSON.stringify(error, null, 2);
    } catch {
      // If stringification fails, try to extract properties
      const errorObj = error as Record<string, unknown>;
      const parts: string[] = [];
      
      for (const [key, value] of Object.entries(errorObj)) {
        try {
          parts.push(`${key}: ${JSON.stringify(value, null, 2)}`);
        } catch {
          parts.push(`${key}: ${String(value)}`);
        }
      }
      
      return parts.join("\n");
    }
  }

  return String(error);
}

/**
 * Enhanced error handler with retry logic
 */
export interface RetryOptions {
  maxAttempts?: number;
  delayMs?: number;
  exponentialBackoff?: boolean;
  onRetry?: (attempt: number, error: Error) => void;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxAttempts = 3,
    delayMs = 1000,
    exponentialBackoff = true,
    onRetry,
  } = options;

  let lastError: Error;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt < maxAttempts) {
        onRetry?.(attempt, lastError);
        const delay = exponentialBackoff ? delayMs * Math.pow(2, attempt - 1) : delayMs;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError!;
}

/**
 * API error handler
 */
export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public data?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function handleApiResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const contentType = response.headers.get('content-type');
    let errorMessage = `API error: ${response.status} ${response.statusText}`;
    let errorData: unknown;

    if (contentType?.includes('application/json')) {
      try {
        errorData = await response.json();
        if (errorData && typeof errorData === 'object') {
          const data = errorData as Record<string, unknown>;
          errorMessage = (data.message || data.error || errorMessage) as string;
        }
      } catch {
        // Failed to parse JSON, use default message
      }
    }

    throw new ApiError(errorMessage, response.status, errorData);
  }

  return response.json();
}

/**
 * Format error message for user display
 */
export function formatErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }

  if (error instanceof Error) {
    // Network errors
    if (error.message.includes('fetch') || error.message.includes('network')) {
      return 'Network error. Please check your connection and try again.';
    }

    // Timeout errors
    if (error.message.includes('timeout')) {
      return 'Request timed out. Please try again.';
    }

    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  return 'An unexpected error occurred. Please try again.';
}

/**
 * Wallet connection error handler
 */
export function formatWalletError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);

  if (message.includes('No wallet')) {
    return 'No wallet detected. Please install a Sui wallet like Sui Wallet or Martian.';
  }

  if (message.includes('rejected') || message.includes('denied')) {
    return 'Wallet connection rejected. Please approve the connection request.';
  }

  if (message.includes('locked')) {
    return 'Wallet is locked. Please unlock your wallet and try again.';
  }

  if (message.includes('chain')) {
    return 'Wrong network. Please switch to Sui Mainnet in your wallet.';
  }

  return 'Failed to connect wallet. Please try again.';
}

/**
 * Check if a Sui transaction result indicates success
 * The onSuccess callback fires when transaction is submitted, but we need to check the actual status
 */
export function isTransactionSuccessful(result: any): boolean {
  if (!result) {
    return false;
  }

  // Check effects status
  const status = result.effects?.status?.status;
  if (status === "success") {
    return true;
  }

  // Check for error status
  if (status === "failure" || result.effects?.status?.error) {
    return false;
  }

  // If status is undefined or unknown, check if there are any errors
  if (result.effects?.status?.error) {
    return false;
  }

  // Default to checking if digest exists (transaction was at least submitted)
  // But we should verify the actual status
  return !!result.digest;
}

/**
 * Extract error from transaction result if it failed
 */
export function extractTransactionResultError(result: any): string | null {
  if (!result) {
    return "No transaction result";
  }

  const status = result.effects?.status;
  
  if (status?.status === "failure" || status?.error) {
    const error = status.error || status;
    if (typeof error === "string") {
      return error;
    }
    if (error?.message) {
      return error.message;
    }
    if (error?.code) {
      return `Transaction failed with code: ${error.code}`;
    }
    return "Transaction failed on-chain";
  }

  return null;
}

/**
 * Safe JSON parse with fallback
 */
export function safeParse<T>(json: string, fallback: T): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

/**
 * Debounce function for input handlers
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  waitMs: number
): (...args: Parameters<T>) => void {
  let timeoutId: NodeJS.Timeout;

  return function (this: any, ...args: Parameters<T>) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(this, args), waitMs);
  };
}

/**
 * Format file size for display
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

/**
 * Validate file type and size
 */
export function validateFile(
  file: File,
  options: {
    maxSizeMB?: number;
    allowedTypes?: string[];
  } = {}
): { valid: boolean; error?: string } {
  const { maxSizeMB = 10, allowedTypes } = options;

  if (allowedTypes && !allowedTypes.some((type) => file.type.includes(type))) {
    return {
      valid: false,
      error: `Invalid file type. Allowed types: ${allowedTypes.join(', ')}`,
    };
  }

  const maxSizeBytes = maxSizeMB * 1024 * 1024;
  if (file.size > maxSizeBytes) {
    return {
      valid: false,
      error: `File too large. Maximum size: ${maxSizeMB}MB`,
    };
  }

  return { valid: true };
}
