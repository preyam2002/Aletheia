/**
 * Form validation utilities
 */

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validate market statement
 */
export function validateMarketStatement(statement: string): ValidationResult {
  if (!statement || statement.trim().length === 0) {
    return { valid: false, error: "Statement is required" };
  }

  if (statement.trim().length < 10) {
    return { valid: false, error: "Statement must be at least 10 characters" };
  }

  if (statement.trim().length > 500) {
    return {
      valid: false,
      error: "Statement must be less than 500 characters",
    };
  }

  // Check if it's a question
  if (!statement.trim().endsWith("?")) {
    return {
      valid: false,
      error: "Statement should be a question ending with ?",
    };
  }

  return { valid: true };
}

/**
 * Validate evidence text
 */
export function validateEvidence(evidence: string): ValidationResult {
  if (!evidence || evidence.trim().length === 0) {
    return { valid: false, error: "Evidence is required" };
  }

  if (evidence.trim().length < 20) {
    return { valid: false, error: "Evidence must be at least 20 characters" };
  }

  if (evidence.trim().length > 5000) {
    return {
      valid: false,
      error: "Evidence must be less than 5000 characters",
    };
  }

  return { valid: true };
}

/**
 * Validate resolve date
 */
export function validateResolveDate(resolveTime: string): ValidationResult {
  if (!resolveTime) {
    return { valid: false, error: "Resolution date is required" };
  }

  const resolveDate = new Date(resolveTime);
  if (isNaN(resolveDate.getTime())) {
    return { valid: false, error: "Invalid date format" };
  }

  const now = new Date();
  const minDate = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours from now

  if (resolveDate < minDate) {
    return {
      valid: false,
      error: "Resolution date must be at least 24 hours in the future",
    };
  }

  const maxDate = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000); // 1 year from now
  if (resolveDate > maxDate) {
    return {
      valid: false,
      error: "Resolution date cannot be more than 1 year in the future",
    };
  }

  return { valid: true };
}

/**
 * Validate liquidity parameter
 */
export function validateLiquidityParam(
  liquidityParam: string
): ValidationResult {
  const value = parseFloat(liquidityParam);

  if (isNaN(value)) {
    return { valid: false, error: "Liquidity parameter must be a number" };
  }

  if (value <= 0) {
    return {
      valid: false,
      error: "Liquidity parameter must be greater than 0",
    };
  }

  return { valid: true };
}

/**
 * Validate initial funding
 */
export function validateInitialFunding(
  initialFunding: string,
  liquidityParam: string
): ValidationResult {
  const funding = parseFloat(initialFunding);
  const liquidity = parseInt(liquidityParam);

  if (isNaN(funding)) {
    return { valid: false, error: "Initial funding must be a number" };
  }

  if (funding < 0.001) {
    return {
      valid: false,
      error: "Initial funding must be at least 0.001 SUI",
    };
  }

  if (funding > 10000) {
    return { valid: false, error: "Initial funding cannot exceed 10,000 SUI" };
  }

  // Check if funding matches liquidity recommendation
  const recommended = liquidity / 1000;
  if (Math.abs(funding - recommended) > recommended * 0.5) {
    return {
      valid: true,
      error: `Recommended: ${recommended.toFixed(
        3
      )} SUI for liquidity parameter ${liquidity}`,
    };
  }

  return { valid: true };
}

/**
 * Validate SUI amount
 */
export function validateSUIAmount(
  amount: string,
  min = 0,
  max = 1000000
): ValidationResult {
  const value = parseFloat(amount);

  if (isNaN(value)) {
    return { valid: false, error: "Amount must be a valid number" };
  }

  if (value <= min) {
    return { valid: false, error: `Amount must be greater than ${min} SUI` };
  }

  if (value > max) {
    return { valid: false, error: `Amount cannot exceed ${max} SUI` };
  }

  return { valid: true };
}

/**
 * Validate Sui address
 */
export function validateSuiAddress(address: string): ValidationResult {
  if (!address) {
    return { valid: false, error: "Address is required" };
  }

  // Sui addresses start with 0x and are 64 hex characters (66 total)
  const addressPattern = /^0x[a-fA-F0-9]{64}$/;

  if (!addressPattern.test(address)) {
    return { valid: false, error: "Invalid Sui address format" };
  }

  return { valid: true };
}

/**
 * Validate URL
 */
export function validateURL(url: string): ValidationResult {
  if (!url) {
    return { valid: false, error: "URL is required" };
  }

  try {
    new URL(url);
    return { valid: true };
  } catch {
    return { valid: false, error: "Invalid URL format" };
  }
}

/**
 * Validate percentage (0-100)
 */
export function validatePercentage(value: string): ValidationResult {
  const num = parseFloat(value);

  if (isNaN(num)) {
    return { valid: false, error: "Must be a valid number" };
  }

  if (num < 0 || num > 100) {
    return { valid: false, error: "Must be between 0 and 100" };
  }

  return { valid: true };
}

/**
 * Sanitize input to prevent XSS
 */
export function sanitizeInput(input: string): string {
  return input
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

/**
 * Validate all market creation fields
 */
export interface MarketFormData {
  statement: string;
  evidence: string;
  resolveTime: string;
  liquidityParam: string;
  initialFunding: string;
}

export interface MarketFormErrors {
  statement?: string;
  evidence?: string;
  resolveTime?: string;
  liquidityParam?: string;
  initialFunding?: string;
}

export function validateMarketForm(data: MarketFormData): {
  valid: boolean;
  errors: MarketFormErrors;
} {
  const errors: MarketFormErrors = {};

  const statementResult = validateMarketStatement(data.statement);
  if (!statementResult.valid) {
    errors.statement = statementResult.error;
  }

  const evidenceResult = validateEvidence(data.evidence);
  if (!evidenceResult.valid) {
    errors.evidence = evidenceResult.error;
  }

  const resolveTimeResult = validateResolveDate(data.resolveTime);
  if (!resolveTimeResult.valid) {
    errors.resolveTime = resolveTimeResult.error;
  }

  const liquidityResult = validateLiquidityParam(data.liquidityParam);
  if (!liquidityResult.valid) {
    errors.liquidityParam = liquidityResult.error;
  }

  const fundingResult = validateInitialFunding(
    data.initialFunding,
    data.liquidityParam
  );
  if (!fundingResult.valid) {
    errors.initialFunding = fundingResult.error;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
