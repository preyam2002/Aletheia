import OpenAI from "openai";
import { SuiClient } from "@mysten/sui/client";
import { WalrusClient } from "./walrus";

export interface VerificationResult {
  outcome: boolean;
  confidence: number;
  reasoning: string;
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

    // Use AI to verify the claim
    // Note: Currently using test result. Uncomment below to use actual OpenAI API
    const _prompt = `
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

    // const aiStart = Date.now();
    // const response = await this.openai.chat.completions.create({
    //   model: 'gpt-4-turbo-preview',
    //   messages: [{ role: 'user', content: _prompt }],
    //   response_format: { type: 'json_object' },
    // });
    // const aiTime = Date.now() - aiStart;
    // console.log(`   OpenAI API responded in ${aiTime}ms`);

    // const parseStart = Date.now();
    // const result = JSON.parse(response.choices[0].message.content || '{}');
    // const parseTime = Date.now() - parseStart;
    // console.log(`   Response parsed in ${parseTime}ms`);

    // Using test result for now
    const result = {
      outcome: true,
      confidence: 1.0,
      reasoning: "This is a test result",
    };

    const totalTime = Date.now() - startTime;
    console.log(
      `${colors.blue}[AI ORACLE] Verification result:${colors.reset}`
    );
    console.log(
      `   Outcome: ${
        result.outcome ? colors.green + "TRUE" : colors.yellow + "FALSE"
      }${colors.reset}`
    );
    console.log(`   Confidence: ${(result.confidence * 100).toFixed(2)}%`);
    console.log(
      `   Reasoning: ${result.reasoning.substring(0, 200)}${
        result.reasoning.length > 200 ? "..." : ""
      }`
    );
    console.log(`   Total processing time: ${totalTime}ms`);
    console.log(
      `${colors.cyan}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${colors.reset}`
    );

    return result;
  }
}
