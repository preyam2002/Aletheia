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
