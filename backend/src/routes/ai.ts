import express from 'express';
import {
  generateMarketSuggestions,
  generateTrendingTopics,
  suggestSimilarMarkets,
  validateMarketStatement,
} from '../services/aiMarketSuggestions';
import { MarketSuggestion } from '../models/MarketSuggestion';
import Trade from '../models/Trade';
import Market from '../models/Market';

const router = express.Router();

// Get AI-generated market suggestions with pagination and personalization
router.get('/suggestions', async (req, res) => {
  try {
    // Check if OpenAI API key is configured
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({
        error: 'AI features are not available',
        message: 'OPENAI_API_KEY environment variable is required for AI market suggestions. Please set OPENAI_API_KEY to use this feature.',
        suggestions: [],
        totalPages: 0,
        currentPage: 1,
      });
    }

    const count = parseInt(req.query.count as string) || 5;
    const page = parseInt(req.query.page as string) || 1;
    const category = req.query.category as string | undefined;
    const personalized = req.query.personalized === 'true';
    const address = req.query.address as string | undefined;
    const sort = (req.query.sort as string) || 'recent';

    let suggestions;

    // Generate new suggestions and save them to database
    const newSuggestions = await generateMarketSuggestions(count, category);

    // Save suggestions to database if they don't exist
    for (const suggestion of newSuggestions) {
      const exists = await MarketSuggestion.findOne({
        statement: suggestion.statement
      });

      if (!exists) {
        await MarketSuggestion.create({
          ...suggestion,
          votes: {
            upvotes: 0,
            downvotes: 0,
          },
        });
      }
    }

    // Build query
    let query: Record<string, unknown> = {};
    if (category) {
      query.category = category;
    }

    // For personalized suggestions, filter by user's trading history
    if (personalized && address) {
      const userTrades = await Trade.find({ trader: address }).limit(50).lean();
      const marketIds = [...new Set(userTrades.map((t) => t.marketId))];

      if (marketIds.length > 0) {
        const markets = await Market.find({ marketId: { $in: marketIds } }).lean();
        const userCategories = [...new Set(markets.map((m) => m.category).filter(Boolean))];

        if (userCategories.length > 0) {
          query.category = { $in: userCategories };
        }
      }
    }

    // Sort logic
    let sortQuery: Record<string, number> = {};
    if (sort === 'popular') {
      sortQuery = { 'votes.upvotes': -1 };
    } else if (sort === 'trending') {
      // Combine upvotes and recency
      sortQuery = { 'votes.upvotes': -1, createdAt: -1 };
    } else {
      sortQuery = { createdAt: -1 };
    }

    const skip = (page - 1) * count;
    suggestions = await MarketSuggestion.find(query)
      .sort(sortQuery as Record<string, 1 | -1>)
      .skip(skip)
      .limit(count)
      .lean();

    const total = await MarketSuggestion.countDocuments(query);
    const totalPages = Math.ceil(total / count);

    // Add user vote info if address provided
    if (address) {
      suggestions = suggestions.map(s => ({
        ...s,
        votes: {
          ...s.votes,
          userVote: s.votes?.voters?.find((v) => v.address === address)?.vote || null,
        },
      }));
    }

    res.json({
      suggestions,
      totalPages,
      currentPage: page,
    });
  } catch (error) {
    console.error('Error generating suggestions:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to generate suggestions';
    
    // If it's an API key error, return 503, otherwise 500
    const statusCode = errorMessage.includes('OPENAI_API_KEY') ? 503 : 500;
    
    res.status(statusCode).json({
      error: 'Failed to generate suggestions',
      message: errorMessage,
      suggestions: [],
      totalPages: 0,
      currentPage: 1,
    });
  }
});

// Get trending topics
router.get('/trending-topics', async (req, res) => {
  try {
    // Check if OpenAI API key is configured
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({
        error: 'AI features are not available',
        message: 'OPENAI_API_KEY environment variable is required for trending topics. Please set OPENAI_API_KEY to use this feature.',
        topics: [],
      });
    }

    const topics = await generateTrendingTopics();
    res.json({ topics });
  } catch (error) {
    console.error('Error getting trending topics:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to get trending topics';
    
    // If it's an API key error, return 503, otherwise 500
    const statusCode = errorMessage.includes('OPENAI_API_KEY') ? 503 : 500;
    
    res.status(statusCode).json({
      error: 'Failed to get trending topics',
      message: errorMessage,
      topics: [],
    });
  }
});

// Get similar markets for a given statement
router.post('/similar', async (req, res) => {
  try {
    // Check if OpenAI API key is configured
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({
        error: 'AI features are not available',
        message: 'OPENAI_API_KEY environment variable is required for similar market suggestions. Please set OPENAI_API_KEY to use this feature.',
        suggestions: [],
      });
    }

    const { statement, count } = req.body;

    if (!statement) {
      return res.status(400).json({ error: 'Statement required' });
    }

    const suggestions = await suggestSimilarMarkets(
      statement,
      count || 3
    );
    res.json(suggestions);
  } catch (error) {
    console.error('Error generating similar markets:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to generate similar markets';
    
    // If it's an API key error, return 503, otherwise 500
    const statusCode = errorMessage.includes('OPENAI_API_KEY') ? 503 : 500;
    
    res.status(statusCode).json({
      error: 'Failed to generate similar markets',
      message: errorMessage,
      suggestions: [],
    });
  }
});

// Validate a market statement
router.post('/validate', async (req, res) => {
  try {
    // Check if OpenAI API key is configured
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({
        error: 'AI features are not available',
        message: 'OPENAI_API_KEY environment variable is required for market statement validation. Please set OPENAI_API_KEY to use this feature.',
        isValid: true,
        score: 50,
        issues: [],
        suggestions: [],
      });
    }

    const { statement } = req.body;

    if (!statement) {
      return res.status(400).json({ error: 'Statement required' });
    }

    const validation = await validateMarketStatement(statement);
    res.json(validation);
  } catch (error) {
    console.error('Error validating statement:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to validate statement';
    
    // If it's an API key error, return 503, otherwise 500
    const statusCode = errorMessage.includes('OPENAI_API_KEY') ? 503 : 500;
    
    res.status(statusCode).json({
      error: 'Failed to validate statement',
      message: errorMessage,
      isValid: false,
      score: 0,
      issues: [],
      suggestions: [],
    });
  }
});

// Vote on a suggestion
router.post('/vote', async (req, res) => {
  try {
    const { suggestionId, voteType, address } = req.body;

    if (!suggestionId || !voteType || !address) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (voteType !== 'up' && voteType !== 'down') {
      return res.status(400).json({ error: 'Invalid vote type' });
    }

    const suggestion = await MarketSuggestion.findById(suggestionId);
    if (!suggestion) {
      return res.status(404).json({ error: 'Suggestion not found' });
    }

    // Initialize votes if not exists
    if (!suggestion.votes) {
      suggestion.votes = {
        upvotes: 0,
        downvotes: 0,
        voters: [],
      };
    }

    // Check if user already voted
    const voterIndex = suggestion.votes.voters?.findIndex((v) => v.address === address);

    if (voterIndex !== undefined && voterIndex !== -1 && suggestion.votes.voters) {
      const previousVote = suggestion.votes.voters[voterIndex].vote;

      // Remove previous vote count
      if (previousVote === 'up') {
        suggestion.votes.upvotes = Math.max(0, (suggestion.votes.upvotes || 0) - 1);
      } else {
        suggestion.votes.downvotes = Math.max(0, (suggestion.votes.downvotes || 0) - 1);
      }

      // If same vote, remove it (toggle off)
      if (previousVote === voteType) {
        suggestion.votes.voters.splice(voterIndex, 1);
      } else {
        // Update to new vote
        suggestion.votes.voters[voterIndex].vote = voteType;
        if (voteType === 'up') {
          suggestion.votes.upvotes = (suggestion.votes.upvotes || 0) + 1;
        } else {
          suggestion.votes.downvotes = (suggestion.votes.downvotes || 0) + 1;
        }
      }
    } else {
      // New vote
      if (!suggestion.votes.voters) {
        suggestion.votes.voters = [];
      }
      suggestion.votes.voters.push({ address, vote: voteType });

      if (voteType === 'up') {
        suggestion.votes.upvotes = (suggestion.votes.upvotes || 0) + 1;
      } else {
        suggestion.votes.downvotes = (suggestion.votes.downvotes || 0) + 1;
      }
    }

    await suggestion.save();

    res.json({
      votes: {
        upvotes: suggestion.votes.upvotes,
        downvotes: suggestion.votes.downvotes,
        userVote: suggestion.votes.voters?.find((v) => v.address === address)?.vote || null,
      },
    });
  } catch (error) {
    console.error('Error recording vote:', error);
    res.status(500).json({ error: 'Failed to record vote' });
  }
});

// Get suggestion history
router.get('/suggestions/history', async (req, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 5;

    const skip = (page - 1) * limit;
    const suggestions = await MarketSuggestion.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await MarketSuggestion.countDocuments();
    const totalPages = Math.ceil(total / limit);

    res.json({
      suggestions,
      totalPages,
      currentPage: page,
    });
  } catch (error) {
    console.error('Error loading suggestion history:', error);
    res.status(500).json({ error: 'Failed to load suggestion history' });
  }
});

// Get AI-powered market advice
router.get('/market-advice/:marketId', async (req, res) => {
  try {
    const { marketId: _marketId } = req.params;
    const { statement, category, probability } = req.query;

    if (!statement) {
      return res.status(400).json({ error: 'Market statement is required' });
    }

    // For now, generate deterministic advice based on market data
    // In production, this would call GPT-4 API for real-time analysis
    const currentProb = parseInt(probability as string) || 5000;
    const probPercent = currentProb / 100;

    // Sentiment analysis
    let sentiment: 'bullish' | 'bearish' | 'neutral';
    if (probPercent > 60) {
      sentiment = 'bullish';
    } else if (probPercent < 40) {
      sentiment = 'bearish';
    } else {
      sentiment = 'neutral';
    }

    // Trend analysis
    let trend: 'upward' | 'downward' | 'stable';
    if (probPercent > 55) {
      trend = 'upward';
    } else if (probPercent < 45) {
      trend = 'downward';
    } else {
      trend = 'stable';
    }

    // Risk assessment
    let riskLevel: 'low' | 'medium' | 'high';
    if (probPercent > 70 || probPercent < 30) {
      riskLevel = 'high'; // Extreme probabilities = higher risk of mispricing
    } else if (probPercent > 60 || probPercent < 40) {
      riskLevel = 'medium';
    } else {
      riskLevel = 'low'; // Near 50% = most uncertain = lowest info risk
    }

    // Confidence calculation
    const confidence = Math.min(95, Math.max(40, Math.abs(50 - probPercent) * 2));

    // Generate insights
    const insights = [
      `Market probability is currently at ${probPercent.toFixed(1)}%`,
      sentiment === 'bullish'
        ? 'Strong consensus towards YES outcome'
        : sentiment === 'bearish'
        ? 'Strong consensus towards NO outcome'
        : 'Market participants are divided on the outcome',
      `Risk level is ${riskLevel} based on current pricing`,
    ];

    // Recommendation
    let recommendation: string;
    let suggestedAction: 'buy_yes' | 'buy_no' | 'wait' | 'sell';

    if (probPercent > 65) {
      recommendation =
        'Market shows strong bullish sentiment. Consider waiting for a correction if you want to buy YES, or look for value in the NO outcome.';
      suggestedAction = 'wait';
    } else if (probPercent < 35) {
      recommendation =
        'Market shows strong bearish sentiment. Consider waiting for a correction if you want to buy NO, or look for value in the YES outcome.';
      suggestedAction = 'wait';
    } else if (probPercent >= 50) {
      recommendation =
        'Market is fairly priced with slight bullish bias. Good opportunity to buy YES if you have conviction.';
      suggestedAction = 'buy_yes';
    } else {
      recommendation =
        'Market is fairly priced with slight bearish bias. Good opportunity to buy NO if you have conviction.';
      suggestedAction = 'buy_no';
    }

    // Key factors
    const keyFactors = [
      'Market Probability',
      'Trading Volume',
      'Time to Resolution',
      'Historical Patterns',
      category as string || 'General Category',
    ];

    // Predicted outcome
    const predictedOutcome = probPercent > 50 ? 'yes' : probPercent < 50 ? 'no' : 'uncertain';

    const advice = {
      sentiment,
      confidence: Math.round(confidence),
      trend,
      riskLevel,
      insights,
      recommendation,
      keyFactors,
      predictedOutcome,
      suggestedAction,
    };

    res.json(advice);
  } catch (error) {
    console.error('Error generating market advice:', error);
    res.status(500).json({ error: 'Failed to generate market advice' });
  }
});

export default router;
