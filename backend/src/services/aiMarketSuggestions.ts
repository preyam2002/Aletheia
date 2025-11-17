import OpenAI from 'openai';
import Market from '../models/Market';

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
  try {
    if (!process.env.OPENAI_API_KEY) {
      console.warn('OPENAI_API_KEY not set, returning mock suggestions');
      return getMockSuggestions(count);
    }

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
    return suggestions
      .filter((s: any) => s.statement && s.category)
      .slice(0, count)
      .map((s: any) => ({
        statement: s.statement,
        category: s.category || 'other',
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
    return getMockSuggestions(count);
  }
}

/**
 * Generate trending topics from recent news/events
 */
export async function generateTrendingTopics(): Promise<string[]> {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return [
        'AI developments',
        'Cryptocurrency trends',
        'Tech earnings',
        'Space exploration',
        'Climate tech',
      ];
    }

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
    return [
      'AI developments',
      'Cryptocurrency trends',
      'Tech earnings',
      'Space exploration',
      'Climate tech',
    ];
  }
}

/**
 * Analyze existing market and suggest similar ones
 */
export async function suggestSimilarMarkets(
  marketStatement: string,
  count: number = 3
): Promise<MarketSuggestion[]> {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return getMockSuggestions(count);
    }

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

    return suggestions
      .filter((s: any) => s.statement && s.category)
      .slice(0, count);
  } catch (error) {
    console.error('Error generating similar market suggestions:', error);
    return getMockSuggestions(count);
  }
}

/**
 * Mock suggestions for when OpenAI is not available
 */
function getMockSuggestions(count: number): MarketSuggestion[] {
  const mockSuggestions: MarketSuggestion[] = [
    {
      statement: 'Will Bitcoin reach $100,000 by the end of 2025?',
      category: 'crypto',
      description: 'Bitcoin price prediction for year-end 2025',
      reasoning:
        'Bitcoin has shown strong momentum and institutional adoption continues',
      suggestedDuration: 365,
      estimatedProbability: 4500,
      trending: true,
      tags: ['bitcoin', 'crypto', 'price', 'btc', '100k'],
    },
    {
      statement:
        'Will GPT-5 be released by OpenAI before the end of Q2 2025?',
      category: 'technology',
      description: 'Prediction for next major GPT model release',
      reasoning:
        'OpenAI has been accelerating AI development, but GPT-5 remains uncertain',
      suggestedDuration: 90,
      estimatedProbability: 3000,
      trending: true,
      tags: ['ai', 'openai', 'gpt', 'technology', 'ml'],
    },
    {
      statement: 'Will Ethereum successfully complete the Pectra upgrade in 2025?',
      category: 'crypto',
      description: 'Ethereum protocol upgrade prediction',
      reasoning: 'Major Ethereum upgrades have been planned but often delayed',
      suggestedDuration: 180,
      estimatedProbability: 6500,
      trending: false,
      tags: ['ethereum', 'eth', 'upgrade', 'blockchain', 'pectra'],
    },
    {
      statement: 'Will any human land on Mars before 2030?',
      category: 'science',
      description: 'Mars colonization milestone prediction',
      reasoning: 'SpaceX and NASA have ambitious Mars plans',
      suggestedDuration: 1825,
      estimatedProbability: 2500,
      trending: false,
      tags: ['mars', 'space', 'spacex', 'nasa', 'exploration'],
    },
    {
      statement: 'Will the S&P 500 reach 7000 by end of 2025?',
      category: 'economics',
      description: 'Stock market milestone prediction',
      reasoning: 'Market has been bullish but faces uncertainty',
      suggestedDuration: 365,
      estimatedProbability: 4000,
      trending: false,
      tags: ['sp500', 'stocks', 'market', 'finance', 'economy'],
    },
    {
      statement: 'Will any AI model pass the Turing Test conclusively in 2025?',
      category: 'technology',
      description: 'AI capability milestone prediction',
      reasoning: 'Modern LLMs are approaching human-level conversation',
      suggestedDuration: 365,
      estimatedProbability: 3500,
      trending: true,
      tags: ['ai', 'turing-test', 'technology', 'ml', 'agi'],
    },
  ];

  return mockSuggestions.slice(0, count);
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
  try {
    if (!process.env.OPENAI_API_KEY) {
      return {
        isValid: true,
        score: 75,
        issues: [],
        suggestions: ['Consider being more specific with timeframes'],
      };
    }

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
    return {
      isValid: true,
      score: 75,
      issues: [],
      suggestions: [],
    };
  }
}
