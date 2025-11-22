import OpenAI from "openai";
import { SuiClient } from "@mysten/sui/client";
import { WalrusClient } from "./walrus";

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
    console.log(
      `${colors.cyan}[AI ORACLE] Initializing AIOracleService...${colors.reset}`
    );
    const hasApiKey = !!process.env.OPENAI_API_KEY;
    console.log(
      `   OpenAI API Key: ${
        hasApiKey ? colors.green + "SET" : colors.yellow + "NOT SET"
      }${colors.reset}`
    );

    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
    this.walrus = new WalrusClient();
    this.suiClient = suiClient;

    console.log(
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
    console.log(
      `${colors.cyan}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}`
    );
    console.log(
      `${colors.blue}[AI ORACLE] Starting claim verification...${colors.reset}`
    );
    console.log(
      `   Claim: ${claim.substring(0, 100)}${claim.length > 100 ? "..." : ""}`
    );
    console.log(
      `   Evidence Blob ID: ${evidenceBlobId || "N/A (using direct evidence)"}`
    );

    let evidenceText: string;

    if (directEvidence) {
      // Use already decrypted/provided evidence
      evidenceText = directEvidence;
      console.log(
        `${colors.yellow}[AI ORACLE] Using directly provided evidence${colors.reset}`
      );
      console.log(`   Evidence length: ${evidenceText.length} characters`);
      console.log(
        `   Evidence preview: ${evidenceText.substring(0, 150)}${
          evidenceText.length > 150 ? "..." : ""
        }`
      );
    } else {
      // Fetch evidence from Walrus (plain text, no decryption needed)
      console.log(
        `${colors.yellow}[AI ORACLE] Fetching evidence from Walrus...${colors.reset}`
      );
      const walrusStart = Date.now();
      const evidenceBlob = await this.walrus.retrieve(evidenceBlobId);
      const walrusTime = Date.now() - walrusStart;
      console.log(
        `   ${colors.green}Evidence retrieved from Walrus in ${walrusTime}ms${colors.reset}`
      );

      const parseStart = Date.now();
      const evidenceData = JSON.parse(evidenceBlob);

      // Check if this is a media verification market
      if (evidenceData.marketType === "MEDIA_VERIFICATION") {
        console.log(
          `${colors.yellow}[AI ORACLE] Detected MEDIA VERIFICATION market${colors.reset}`
        );
        return await this.verifyMediaClaim(evidenceData, claim);
      }

      evidenceText = evidenceData.evidence;
      const parseTime = Date.now() - parseStart;
      console.log(
        `   ${colors.green}Evidence parsed in ${parseTime}ms${colors.reset}`
      );
      console.log(`   Evidence length: ${evidenceText.length} characters`);
      console.log(
        `   Evidence preview: ${evidenceText.substring(0, 150)}${
          evidenceText.length > 150 ? "..." : ""
        }`
      );
    }

    // Fetch market data to get outcomes
    let outcomes: string[] = ["YES", "NO"]; // Default to binary
    let outcomeCount = 2;

    if (marketId) {
      try {
        console.log(
          `${colors.yellow}[AI ORACLE] Fetching market data for ${marketId}...${colors.reset}`
        );
        const marketObject = await this.suiClient.getObject({
          id: marketId,
          options: { showContent: true },
        });

        if (marketObject.data && "content" in marketObject.data) {
          const content = marketObject.data.content as { fields?: Record<string, unknown> };
          if (content.fields?.outcomes) {
            outcomes = content.fields.outcomes as string[];
            outcomeCount = outcomes.length;
            console.log(
              `   ${colors.green}Market has ${outcomeCount} outcomes: ${outcomes.join(", ")}${colors.reset}`
            );
          }
        }
      } catch (error) {
        console.log(
          `   ${colors.yellow}Could not fetch market data, using binary defaults${colors.reset}`
        );
      }
    }

    // TODO: Implement proper AI-based resolution for multi-outcome markets
    // For now, default to first outcome (index 0)
    const winningOutcomeIndex = 0;

    return {
      winningOutcomeIndex,
      outcome: winningOutcomeIndex === 0, // Backward compatibility
      confidence: 1.0,
      reasoning: "Test reasoning - hardcoded resolution",
    };

    // Use AI to verify the claim
//     const prompt = `
// You are an objective truth verification AI. Analyze the following claim and evidence, then determine if the claim is TRUE or FALSE.

// CLAIM: ${claim}

// EVIDENCE: ${evidenceText}

// Respond in JSON format:
// {
//   "outcome": true/false,
//   "confidence": 0.0-1.0,
//   "reasoning": "brief explanation"
// }
// `;

//     console.log(
//       `${colors.yellow}[AI ORACLE] Sending request to OpenAI GPT-4...${colors.reset}`
//     );
//     const aiStart = Date.now();
//     const response = await this.openai.chat.completions.create({
//       model: "gpt-4-turbo-preview",
//       messages: [{ role: "user", content: prompt }],
//       response_format: { type: "json_object" },
//     });
//     const aiTime = Date.now() - aiStart;
//     console.log(
//       `   ${colors.green}OpenAI API responded in ${aiTime}ms${colors.reset}`
//     );

//     const parseStart = Date.now();
//     const result = JSON.parse(response.choices[0].message.content || "{}");
//     const parseTime = Date.now() - parseStart;
//     console.log(
//       `   ${colors.green}Response parsed in ${parseTime}ms${colors.reset}`
//     );

//     const totalTime = Date.now() - startTime;
//     console.log(
//       `${colors.blue}[AI ORACLE] Verification result:${colors.reset}`
//     );
//     console.log(
//       `   Outcome: ${
//         result.outcome ? colors.green + "TRUE" : colors.yellow + "FALSE"
//       }${colors.reset}`
//     );
//     console.log(`   Confidence: ${(result.confidence * 100).toFixed(2)}%`);
//     console.log(
//       `   Reasoning: ${result.reasoning.substring(0, 200)}${
//         result.reasoning.length > 200 ? "..." : ""
//       }`
//     );
//     console.log(`   Total processing time: ${totalTime}ms`);
//     console.log(
//       `${colors.cyan}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}`
//     );

//     return result;
  }

  /**
   * Verify media authenticity claims (AI-generated detection, deep fake detection, etc.)
   */
  async verifyMediaClaim(
    evidenceData: any,
    claim: string
  ): Promise<VerificationResult> {
    const startTime = Date.now();
    console.log(
      `${colors.cyan}[MEDIA VERIFICATION] Analyzing media claim...${colors.reset}`
    );

    try {
      // Extract metadata from blob (SEAL/Walrus skipped for now)
      const metadataBlobId = evidenceData.encryptedMetadataBlobId;
      console.log(`   Metadata blob: ${metadataBlobId}`);

      // For now, treat metadata as plain text (SEAL/Walrus skipped)
      // If it's JSON, parse it; otherwise use it as-is
      let decryptedMetadata: string;
      try {
        // Try to parse as JSON first
        const parsed = JSON.parse(metadataBlobId);
        decryptedMetadata =
          typeof parsed === "string" ? parsed : JSON.stringify(parsed);
      } catch {
        // If not JSON, use as plain text
        decryptedMetadata = metadataBlobId;
      }

      console.log(
        `   ${colors.green}Metadata loaded successfully${colors.reset}`
      );
      console.log(
        `   Metadata preview:\n${decryptedMetadata.substring(0, 300)}...`
      );

      // Build prompt for GPT-4 Vision (or regular GPT-4 with metadata analysis)
      const prompt = `
You are an expert AI-generated image detection system. Analyze the following metadata from an image and determine if the claim is TRUE or FALSE.

CLAIM: ${claim}

IMAGE METADATA:
${decryptedMetadata}

ANALYSIS GUIDELINES:
1. Look for EXIF data presence/absence (AI images often lack EXIF)
2. Check for software tags indicating AI generation tools
3. Analyze compression patterns (unusual compression may indicate AI)
4. Review filename patterns for AI tool references
5. Consider file size relative to resolution
6. Evaluate suspicious patterns flagged in the metadata

Based on this metadata analysis, determine if the claim is TRUE or FALSE.

Respond in JSON format:
{
  "outcome": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "detailed technical explanation based on metadata analysis"
}
`;

      console.log(
        `${colors.yellow}[MEDIA VERIFICATION] Sending to GPT-4...${colors.reset}`
      );
      const aiStart = Date.now();
      const response = await this.openai.chat.completions.create({
        model: "gpt-4-turbo-preview",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      });
      const aiTime = Date.now() - aiStart;
      console.log(
        `   ${colors.green}GPT-4 responded in ${aiTime}ms${colors.reset}`
      );

      const result = JSON.parse(response.choices[0].message.content || "{}");

      const totalTime = Date.now() - startTime;
      console.log(`${colors.blue}[MEDIA VERIFICATION] Result:${colors.reset}`);
      console.log(
        `   Outcome: ${
          result.outcome ? colors.green + "TRUE" : colors.yellow + "FALSE"
        }${colors.reset}`
      );
      console.log(`   Confidence: ${(result.confidence * 100).toFixed(2)}%`);
      console.log(`   Reasoning: ${result.reasoning}`);
      console.log(`   Total time: ${totalTime}ms`);

      // Convert boolean outcome to index for backward compatibility
      const winningOutcomeIndex = result.outcome ? 0 : 1;

      return {
        winningOutcomeIndex,
        outcome: result.outcome,
        confidence: result.confidence,
        reasoning: result.reasoning,
      };
    } catch (error) {
      console.error(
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
