/**
 * Multi-Oracle Service
 * Aggregates predictions from multiple AI providers for increased reliability
 * Supports: OpenAI GPT-4, Anthropic Claude, Google Gemini, and more
 */

import OpenAI from "openai";
import { VerificationResult } from "./aiOracle";

export interface OracleProvider {
  name: string;
  weight: number; // Reputation-based weight (0-1)
  enabled: boolean;
}

export interface MultiOracleResult {
  consensus: boolean; // Consensus outcome
  confidence: number; // Weighted average confidence
  individualResults: {
    provider: string;
    outcome: boolean;
    confidence: number;
    reasoning: string;
  }[];
  consensusStrength: number; // How strong is the consensus (0-1)
}

export class MultiOracleService {
  private openai: OpenAI;
  private providers: Map<string, OracleProvider>;

  constructor() {
    // Initialize OpenAI
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });

    // Initialize provider registry
    this.providers = new Map();

    // Register available providers
    this.registerProvider("openai-gpt4", 1.0, !!process.env.OPENAI_API_KEY);
    this.registerProvider("anthropic-claude", 0.9, !!process.env.ANTHROPIC_API_KEY);
    this.registerProvider("google-gemini", 0.85, !!process.env.GOOGLE_API_KEY);
  }

  /**
   * Register an oracle provider
   */
  registerProvider(name: string, weight: number, enabled: boolean) {
    this.providers.set(name, { name, weight, enabled });
    console.log(`[MULTI-ORACLE] Registered provider: ${name} (weight: ${weight}, enabled: ${enabled})`);
  }

  /**
   * Update provider weight based on reputation
   */
  updateProviderWeight(name: string, newWeight: number) {
    const provider = this.providers.get(name);
    if (provider) {
      provider.weight = newWeight;
      console.log(`[MULTI-ORACLE] Updated ${name} weight to ${newWeight}`);
    }
  }

  /**
   * Verify claim using multiple oracle providers
   */
  async verifyWithMultipleOracles(
    claim: string,
    evidence: string
  ): Promise<MultiOracleResult> {
    console.log(`[MULTI-ORACLE] Starting multi-oracle verification...`);
    console.log(`   Claim: ${claim.substring(0, 100)}...`);
    console.log(`   Enabled providers: ${this.getEnabledProviders().join(", ")}`);

    const results: MultiOracleResult["individualResults"] = [];

    // Query each enabled provider in parallel
    const promises: Promise<void>[] = [];

    for (const [providerName, provider] of this.providers) {
      if (!provider.enabled) continue;

      promises.push(
        this.queryProvider(providerName, claim, evidence)
          .then((result) => {
            results.push({
              provider: providerName,
              ...result,
            });
          })
          .catch((error) => {
            console.error(`[MULTI-ORACLE] ${providerName} failed:`, error.message);
            // Continue with other providers even if one fails
          })
      );
    }

    // Wait for all providers to respond
    await Promise.all(promises);

    // Aggregate results
    return this.aggregateResults(results);
  }

  /**
   * Query a specific AI provider
   */
  private async queryProvider(
    providerName: string,
    claim: string,
    evidence: string
  ): Promise<{ outcome: boolean; confidence: number; reasoning: string }> {
    const prompt = `
You are an objective truth verification AI. Analyze the following claim and evidence, then determine if the claim is TRUE or FALSE.

CLAIM: ${claim}

EVIDENCE: ${evidence}

Respond in JSON format:
{
  "outcome": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation"
}
`;

    switch (providerName) {
      case "openai-gpt4":
        return this.queryOpenAI(prompt);

      case "anthropic-claude":
        return this.queryAnthropic(prompt);

      case "google-gemini":
        return this.queryGemini(prompt);

      default:
        throw new Error(`Unknown provider: ${providerName}`);
    }
  }

  /**
   * Query OpenAI GPT-4
   */
  private async queryOpenAI(
    prompt: string
  ): Promise<{ outcome: boolean; confidence: number; reasoning: string }> {
    const response = await this.openai.chat.completions.create({
      model: "gpt-4-turbo-preview",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
    });

    const result = JSON.parse(response.choices[0].message.content || "{}");
    return result;
  }

  /**
   * Query Anthropic Claude (placeholder - implement when API key available)
   */
  private async queryAnthropic(
    prompt: string
  ): Promise<{ outcome: boolean; confidence: number; reasoning: string }> {
    // TODO: Implement Anthropic API when available
    // For now, return a simulated response
    console.log(`[MULTI-ORACLE] Claude query (simulated)`);
    throw new Error("Anthropic Claude not configured");
  }

  /**
   * Query Google Gemini (placeholder - implement when API key available)
   */
  private async queryGemini(
    prompt: string
  ): Promise<{ outcome: boolean; confidence: number; reasoning: string }> {
    // TODO: Implement Google Gemini API when available
    console.log(`[MULTI-ORACLE] Gemini query (simulated)`);
    throw new Error("Google Gemini not configured");
  }

  /**
   * Aggregate results from multiple providers using weighted voting
   */
  private aggregateResults(
    results: MultiOracleResult["individualResults"]
  ): MultiOracleResult {
    if (results.length === 0) {
      throw new Error("No oracle results to aggregate");
    }

    console.log(`[MULTI-ORACLE] Aggregating ${results.length} oracle results...`);

    // Calculate weighted votes
    let weightedTrue = 0;
    let weightedFalse = 0;
    let totalWeight = 0;
    let weightedConfidence = 0;

    for (const result of results) {
      const provider = this.providers.get(result.provider);
      const weight = provider?.weight || 1.0;

      totalWeight += weight;
      weightedConfidence += result.confidence * weight;

      if (result.outcome) {
        weightedTrue += weight * result.confidence;
      } else {
        weightedFalse += weight * result.confidence;
      }

      console.log(
        `   ${result.provider}: ${result.outcome ? "TRUE" : "FALSE"} (${(result.confidence * 100).toFixed(1)}%) [weight: ${weight}]`
      );
    }

    // Determine consensus
    const consensus = weightedTrue > weightedFalse;
    const avgConfidence = weightedConfidence / totalWeight;

    // Calculate consensus strength (0-1)
    const totalWeightedVotes = weightedTrue + weightedFalse;
    const consensusStrength = Math.max(weightedTrue, weightedFalse) / totalWeightedVotes;

    console.log(`[MULTI-ORACLE] Consensus: ${consensus ? "TRUE" : "FALSE"}`);
    console.log(`   Weighted TRUE votes: ${weightedTrue.toFixed(2)}`);
    console.log(`   Weighted FALSE votes: ${weightedFalse.toFixed(2)}`);
    console.log(`   Consensus strength: ${(consensusStrength * 100).toFixed(1)}%`);
    console.log(`   Average confidence: ${(avgConfidence * 100).toFixed(1)}%`);

    return {
      consensus,
      confidence: avgConfidence,
      individualResults: results,
      consensusStrength,
    };
  }

  /**
   * Get list of enabled providers
   */
  private getEnabledProviders(): string[] {
    return Array.from(this.providers.values())
      .filter((p) => p.enabled)
      .map((p) => p.name);
  }

  /**
   * Check if we should use multi-oracle consensus
   * (Use when market has high stakes or low confidence from single oracle)
   */
  shouldUseMultiOracle(marketStake: number, singleOracleConfidence: number): boolean {
    // Use multi-oracle if:
    // 1. Market stake is high (> 10000 SUI)
    // 2. Single oracle confidence is low (< 0.8)
    // 3. More than 1 provider is enabled
    const enabledCount = this.getEnabledProviders().length;
    return (
      enabledCount > 1 &&
      (marketStake > 10000 || singleOracleConfidence < 0.8)
    );
  }
}
