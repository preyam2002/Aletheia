import OpenAI from "openai";
import { SuiClient } from "@mysten/sui/client";
import { WalrusClient } from "./walrus";
import { getConfig } from "./utils/config";
import { logger } from "./utils/logger";

export interface VerificationResult {
  winningOutcomeIndex: number; // Index of the winning outcome (0 to N-1)
  confidence: number;
  reasoning: string;
  // Deprecated: kept for backward compatibility
  outcome?: boolean; // For binary markets: true = index 0 (YES), false = index 1 (NO)
}

// ANSI color codes
const colors = {
  reset: "\x1b[0m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
};

export class AIOracleService {
  private openai: OpenAI;
  private walrus: WalrusClient;
  private suiClient: SuiClient;

  constructor(suiClient: SuiClient) {
    logger.info(
      `${colors.cyan}[AI ORACLE] Initializing AIOracleService...${colors.reset}`
    );
    const config = getConfig();
    const hasApiKey = !!config.openaiApiKey;
    logger.info(
      `   OpenAI API Key: ${
        hasApiKey ? colors.green + "SET" : colors.yellow + "NOT SET"
      }${colors.reset}`
    );

    this.openai = new OpenAI({
      apiKey: config.openaiApiKey,
    });
    this.walrus = new WalrusClient();
    this.suiClient = suiClient;

    logger.info(
      `${colors.green}[AI ORACLE] AIOracleService initialized${colors.reset}`
    );
  }

  async verifyClaimWithEvidence(
    claim: string,
    evidenceBlobId: string,
    marketId?: string, // Market ID to fetch outcome options
    directEvidence?: string // For already decrypted evidence
  ): Promise<VerificationResult> {
    const startTime = Date.now();
    logger.verbose(
      `${colors.cyan}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}`
    );
    logger.verbose(
      `${colors.blue}[AI ORACLE] Starting claim verification...${colors.reset}`
    );
    logger.verbose(
      `   Claim: ${claim.substring(0, 100)}${claim.length > 100 ? "..." : ""}`
    );
    logger.verbose(
      `   Evidence Blob ID: ${evidenceBlobId || "N/A (using direct evidence)"}`
    );

    let evidenceText: string;

    if (directEvidence) {
      // Use already decrypted/provided evidence
      evidenceText = directEvidence;
      logger.verbose(
        `${colors.yellow}[AI ORACLE] Using directly provided evidence${colors.reset}`
      );
      logger.verbose(`   Evidence length: ${evidenceText.length} characters`);
      logger.verbose(
        `   Evidence preview: ${evidenceText.substring(0, 150)}${
          evidenceText.length > 150 ? "..." : ""
        }`
      );
    } else {
      // Fetch evidence from Walrus (plain text, no decryption needed)
      logger.verbose(
        `${colors.yellow}[AI ORACLE] Fetching evidence from Walrus...${colors.reset}`
      );
      const walrusStart = Date.now();
      const evidenceBlob = await this.walrus.retrieve(evidenceBlobId);
      const walrusTime = Date.now() - walrusStart;
      logger.verbose(
        `   ${colors.green}Evidence retrieved from Walrus in ${walrusTime}ms${colors.reset}`
      );

      const parseStart = Date.now();
      const evidenceData = JSON.parse(evidenceBlob);

      // Check if this is a media verification market
      if (evidenceData.marketType === "MEDIA_VERIFICATION") {
        logger.verbose(
          `${colors.yellow}[AI ORACLE] Detected MEDIA VERIFICATION market${colors.reset}`
        );
        return await this.verifyMediaClaim(evidenceData, claim);
      }

      evidenceText = evidenceData.evidence;
      const parseTime = Date.now() - parseStart;
      logger.verbose(
        `   ${colors.green}Evidence parsed in ${parseTime}ms${colors.reset}`
      );
      logger.verbose(`   Evidence length: ${evidenceText.length} characters`);
      logger.verbose(
        `   Evidence preview: ${evidenceText.substring(0, 150)}${
          evidenceText.length > 150 ? "..." : ""
        }`
      );
    }

    // Fetch market data to get outcomes from MongoDB
    let outcomes: string[] = ["YES", "NO"]; // Default to binary
    let outcomeCount = 2;

    if (marketId) {
      try {
        logger.verbose(
          `${colors.yellow}[AI ORACLE] Fetching market data from MongoDB for ${marketId}...${colors.reset}`
        );
        const { fetchMarketFromMongo } = await import("./utils/marketData");
        const marketData = await fetchMarketFromMongo(marketId);
        if (marketData.outcomes && marketData.outcomes.length > 0) {
          outcomes = marketData.outcomes;
          outcomeCount = outcomes.length;
          logger.verbose(
            `   ${
              colors.green
            }Market has ${outcomeCount} outcomes: ${outcomes.join(", ")}${
              colors.reset
            }`
          );
        }
      } catch {
        logger.verbose(
          `   ${colors.yellow}Could not fetch market data from MongoDB, using binary defaults${colors.reset}`
        );
      }
    }

    // Use AI to verify the claim
    let prompt: string;

    if (outcomeCount === 2) {
      // Binary market: YES/NO
      prompt = `
You are an objective truth verification AI. Analyze the following claim and evidence, then determine if the claim is TRUE or FALSE.

CLAIM: ${claim}

EVIDENCE: ${evidenceText}

Respond in JSON format:
{
  "outcome": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation"
}
`;
    } else {
      // Multi-outcome market: select winning outcome index
      prompt = `
You are an objective truth verification AI. Analyze the following claim and evidence, then determine which outcome is correct.

CLAIM: ${claim}

EVIDENCE: ${evidenceText}

POSSIBLE OUTCOMES:
${outcomes.map((outcome, idx) => `${idx}: ${outcome}`).join("\n")}

Respond in JSON format:
{
  "winningOutcomeIndex": 0-${outcomeCount - 1},
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation of why this outcome is correct"
}
`;
    }

    logger.verbose(
      `${colors.yellow}[AI ORACLE] Sending request to OpenAI GPT-4...${colors.reset}`
    );
    const aiStart = Date.now();
    const response = await this.openai.chat.completions.create({
      model: "gpt-4-turbo-preview",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
    });
    const aiTime = Date.now() - aiStart;
    logger.verbose(
      `   ${colors.green}OpenAI API responded in ${aiTime}ms${colors.reset}`
    );

    const parseStart = Date.now();
    const result = JSON.parse(response.choices[0].message.content || "{}");
    const parseTime = Date.now() - parseStart;
    logger.verbose(
      `   ${colors.green}Response parsed in ${parseTime}ms${colors.reset}`
    );

    const totalTime = Date.now() - startTime;
    logger.info(
      `${colors.blue}[AI ORACLE] Verification result:${colors.reset}`
    );

    // Handle both binary and multi-outcome formats
    let winningOutcomeIndex: number;
    if (outcomeCount === 2) {
      // Binary: convert boolean outcome to index (true = 0, false = 1)
      winningOutcomeIndex = result.outcome === true ? 0 : 1;
      logger.info(
        `   Outcome: ${
          result.outcome
            ? colors.green + "TRUE (index 0)"
            : colors.yellow + "FALSE (index 1)"
        }${colors.reset}`
      );
    } else {
      // Multi-outcome: use winningOutcomeIndex directly
      winningOutcomeIndex = result.winningOutcomeIndex ?? 0;
      if (winningOutcomeIndex < 0 || winningOutcomeIndex >= outcomeCount) {
        logger.warn(
          `   ${colors.yellow}Invalid outcome index ${winningOutcomeIndex}, defaulting to 0${colors.reset}`
        );
        winningOutcomeIndex = 0;
      }
      logger.info(
        `   Winning Outcome: ${colors.green}${outcomes[winningOutcomeIndex]} (index ${winningOutcomeIndex})${colors.reset}`
      );
    }

    logger.info(`   Confidence: ${(result.confidence * 100).toFixed(2)}%`);
    logger.verbose(
      `   Reasoning: ${result.reasoning.substring(0, 200)}${
        result.reasoning.length > 200 ? "..." : ""
      }`
    );
    logger.verbose(`   Total processing time: ${totalTime}ms`);
    logger.verbose(
      `${colors.cyan}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}`
    );

    return {
      winningOutcomeIndex,
      outcome: winningOutcomeIndex === 0, // Backward compatibility for binary markets
      confidence: result.confidence ?? 0.5,
      reasoning: result.reasoning ?? "No reasoning provided",
    };
  }

  /**
   * Verify media authenticity claims (AI-generated detection, deep fake detection, etc.)
   */
  async verifyMediaClaim(
    evidenceData: {
      metadataBlobId?: string;
      mediaBlobId?: string;
      marketType?: string;
      [key: string]: unknown;
    },
    claim: string
  ): Promise<VerificationResult> {
    const startTime = Date.now();
    logger.verbose(
      `${colors.cyan}[MEDIA VERIFICATION] Analyzing media claim...${colors.reset}`
    );

    try {
      // Fetch metadata from Walrus
      const metadataBlobId = evidenceData.metadataBlobId;
      if (!metadataBlobId || typeof metadataBlobId !== "string") {
        throw new Error("Metadata blob ID is missing or invalid");
      }
      logger.verbose(`   Fetching metadata blob: ${metadataBlobId}`);

      const metadataJson = await this.walrus.retrieve(metadataBlobId);
      logger.verbose(
        `   ${colors.green}Metadata fetched successfully${colors.reset}`
      );
      logger.verbose(
        `   Metadata preview:\n${metadataJson.substring(0, 300)}...`
      );

      // Fetch image from Walrus
      const mediaBlobId = evidenceData.mediaBlobId;
      if (!mediaBlobId || typeof mediaBlobId !== "string") {
        throw new Error("Media blob ID is missing or invalid");
      }
      logger.verbose(`   Fetching media blob: ${mediaBlobId}`);

      const imageData = await this.walrus.retrieve(mediaBlobId);
      // Convert to base64 for GPT-4 Vision
      const imageBase64 = Buffer.from(imageData).toString('base64');
      logger.verbose(
        `   ${colors.green}Image fetched and converted to base64${colors.reset}`
      );

      // Build prompt for GPT-4 Vision with both image and metadata
      const textPrompt = `
You are an expert AI-generated image detection system. Analyze both the image and its metadata to determine if the claim is TRUE or FALSE.

CLAIM: ${claim}

IMAGE METADATA:
${metadataJson}

ANALYSIS GUIDELINES:
1. Visually inspect the image for AI generation artifacts (unnatural textures, inconsistent lighting, anatomical errors, etc.)
2. Check EXIF data presence/absence (AI images often lack EXIF)
3. Look for software tags indicating AI generation tools
4. Analyze compression patterns (unusual compression may indicate AI)
5. Review filename patterns for AI tool references
6. Consider file size relative to resolution
7. Look for typical AI generation patterns (smooth textures, repetitive elements, unusual backgrounds)

Based on BOTH the visual analysis and metadata analysis, determine if the claim is TRUE or FALSE.

Respond in JSON format:
{
  "outcome": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "detailed technical explanation based on both visual and metadata analysis"
}
`;

      logger.verbose(
        `${colors.yellow}[MEDIA VERIFICATION] Sending to GPT-4 Vision...${colors.reset}`
      );
      const aiStart = Date.now();
      const response = await this.openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: textPrompt,
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:image/jpeg;base64,${imageBase64}`,
                },
              },
            ],
          },
        ],
        response_format: { type: "json_object" },
      });
      const aiTime = Date.now() - aiStart;
      logger.verbose(
        `   ${colors.green}GPT-4 responded in ${aiTime}ms${colors.reset}`
      );

      const result = JSON.parse(response.choices[0].message.content || "{}");

      const totalTime = Date.now() - startTime;
      logger.info(`${colors.blue}[MEDIA VERIFICATION] Result:${colors.reset}`);
      logger.info(
        `   Outcome: ${
          result.outcome ? colors.green + "TRUE" : colors.yellow + "FALSE"
        }${colors.reset}`
      );
      logger.info(`   Confidence: ${(result.confidence * 100).toFixed(2)}%`);
      logger.verbose(`   Reasoning: ${result.reasoning}`);
      logger.verbose(`   Total time: ${totalTime}ms`);

      // Convert boolean outcome to index for backward compatibility
      const winningOutcomeIndex = result.outcome ? 0 : 1;

      return {
        winningOutcomeIndex,
        outcome: result.outcome,
        confidence: result.confidence,
        reasoning: result.reasoning,
      };
    } catch (error) {
      logger.error(
        `${colors.yellow}[MEDIA VERIFICATION] Error:${colors.reset}`,
        error
      );
      // Return low confidence result on error (NO = index 1)
      return {
        winningOutcomeIndex: 1,
        outcome: false,
        confidence: 0.0,
        reasoning: `Failed to verify media claim: ${
          error instanceof Error ? error.message : "Unknown error"
        }`,
      };
    }
  }
}
