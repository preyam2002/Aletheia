import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || '',
});

export interface MarketSuggestion {
  statement: string;
  category: string;
  description: string;
  reasoning: string;
  suggestedDuration: number; // in days
  estimatedProbability: number; // basis points (0-10000)
  trending: boolean;
  tags: string[];
}

/**
 * Generate market suggestions using GPT-4
 */
export async function generateMarketSuggestions(
  count: number = 5,
  category?: string
): Promise<MarketSuggestion[]> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error(
      'OPENAI_API_KEY environment variable is required for AI market suggestions. ' +
      'Please set OPENAI_API_KEY to use this feature.'
    );
  }

  try {

    const prompt = `You are an AI assistant helping to generate interesting prediction market ideas for a blockchain-based prediction market platform called Aletheia.

Generate ${count} prediction market ideas${category ? ` in the "${category}" category` : ''} that would be interesting for users to bet on. These should be:
1. Clearly verifiable with objective outcomes
2. Relevant and timely (related to current events, technology, or trends)
3. Interesting enough that people would want to trade on them
4. Not too short-term (minimum 7 days, prefer 30-90 days)

For each suggestion, provide:
- statement: A clear YES/NO question (max 150 chars)
- category: One of: crypto, technology, politics, sports, entertainment, science, economics, other
- description: Brief explanation (max 300 chars)
- reasoning: Why this market would be interesting
- suggestedDuration: Number of days until resolution (7-365)
- estimatedProbability: Your estimate of YES probability in basis points (0-10000, where 5000 = 50%)
- trending: Boolean, true if related to current hot topics
- tags: Array of 3-5 relevant tags

Return ONLY a JSON array of market suggestions, no other text.`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      messages: [
        {
          role: 'system',
          content:
            'You are a helpful assistant that generates prediction market ideas. Always respond with valid JSON only.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.8,
      max_tokens: 2000,
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No response from OpenAI');
    }

    const parsed = JSON.parse(content);
    const suggestions = parsed.suggestions || parsed.markets || [parsed];

    // Validate and filter suggestions
    interface SuggestionInput {
      statement?: string;
      category?: string;
      description?: string;
      reasoning?: string;
      suggestedDuration?: number;
      estimatedProbability?: number;
      trending?: boolean;
      tags?: string[];
    }
    return (suggestions as SuggestionInput[])
      .filter((s): s is SuggestionInput & { statement: string; category: string } => 
        Boolean(s.statement && s.category)
      )
      .slice(0, count)
      .map((s) => ({
        statement: s.statement,
        category: s.category,
        description: s.description || '',
        reasoning: s.reasoning || '',
        suggestedDuration: Math.max(7, Math.min(365, s.suggestedDuration || 30)),
        estimatedProbability: Math.max(
          0,
          Math.min(10000, s.estimatedProbability || 5000)
        ),
        trending: s.trending || false,
        tags: Array.isArray(s.tags) ? s.tags.slice(0, 5) : [],
      }));
  } catch (error) {
    console.error('Error generating AI market suggestions:', error);
    throw new Error(
      `Failed to generate market suggestions: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Generate trending topics from recent news/events
 */
export async function generateTrendingTopics(): Promise<string[]> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error(
      'OPENAI_API_KEY environment variable is required for trending topics. ' +
      'Please set OPENAI_API_KEY to use this feature.'
    );
  }

  try {

    const response = await openai.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful assistant that identifies trending topics.',
        },
        {
          role: 'user',
          content: `What are the top 10 trending topics right now across technology, cryptocurrency, politics, and global events? Return ONLY a JSON array of topic strings, no other text. Format: {"topics": ["topic1", "topic2", ...]}`,
        },
      ],
      temperature: 0.7,
      max_tokens: 500,
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No response from OpenAI');
    }

    const parsed = JSON.parse(content);
    return parsed.topics || [];
  } catch (error) {
    console.error('Error generating trending topics:', error);
    throw new Error(
      `Failed to generate trending topics: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Analyze existing market and suggest similar ones
 */
export async function suggestSimilarMarkets(
  marketStatement: string,
  count: number = 3
): Promise<MarketSuggestion[]> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error(
      'OPENAI_API_KEY environment variable is required for similar market suggestions. ' +
      'Please set OPENAI_API_KEY to use this feature.'
    );
  }

  try {

    const response = await openai.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      messages: [
        {
          role: 'system',
          content:
            'You are a helpful assistant that generates related prediction market ideas.',
        },
        {
          role: 'user',
          content: `Given this prediction market: "${marketStatement}"

Generate ${count} similar or related prediction market ideas that users might also be interested in. Return ONLY a JSON array with the same format as before.`,
        },
      ],
      temperature: 0.8,
      max_tokens: 1500,
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No response from OpenAI');
    }

    const parsed = JSON.parse(content);
    const suggestions = parsed.suggestions || parsed.markets || [parsed];

    interface SuggestionInput {
      statement?: string;
      category?: string;
      description?: string;
      reasoning?: string;
      suggestedDuration?: number;
      estimatedProbability?: number;
      trending?: boolean;
      tags?: string[];
    }
    return (suggestions as SuggestionInput[])
      .filter((s): s is SuggestionInput & { statement: string; category: string } => !!(s.statement && s.category))
      .slice(0, count)
      .map((s): MarketSuggestion => ({
        statement: s.statement!,
        category: s.category!,
        description: s.description || '',
        reasoning: s.reasoning || '',
        suggestedDuration: s.suggestedDuration || 30,
        estimatedProbability: s.estimatedProbability || 5000,
        trending: s.trending || false,
        tags: Array.isArray(s.tags) ? s.tags.slice(0, 5) : [],
      }));
  } catch (error) {
    console.error('Error generating similar market suggestions:', error);
    throw new Error(
      `Failed to generate similar market suggestions: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}


/**
 * Check if a market statement is high quality and appropriate
 */
export async function validateMarketStatement(
  statement: string
): Promise<{
  isValid: boolean;
  score: number; // 0-100
  issues: string[];
  suggestions: string[];
}> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error(
      'OPENAI_API_KEY environment variable is required for market statement validation. ' +
      'Please set OPENAI_API_KEY to use this feature.'
    );
  }

  try {

    const response = await openai.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      messages: [
        {
          role: 'system',
          content:
            'You are a helpful assistant that evaluates prediction market statements.',
        },
        {
          role: 'user',
          content: `Evaluate this prediction market statement for quality:

"${statement}"

Check for:
1. Clear YES/NO outcome
2. Objective verifiability
3. Appropriate timeframe
4. No ambiguity
5. Proper grammar and clarity

Return ONLY a JSON object with:
{
  "isValid": boolean,
  "score": number (0-100),
  "issues": ["array of issues found"],
  "suggestions": ["array of improvement suggestions"]
}`,
        },
      ],
      temperature: 0.3,
      max_tokens: 500,
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No response from OpenAI');
    }

    return JSON.parse(content);
  } catch (error) {
    console.error('Error validating market statement:', error);
    throw new Error(
      `Failed to validate market statement: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}
