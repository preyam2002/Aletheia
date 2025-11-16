import express from 'express';
import {
  generateMarketSuggestions,
  generateTrendingTopics,
  suggestSimilarMarkets,
  validateMarketStatement,
} from '../services/aiMarketSuggestions';

const router = express.Router();

// Get AI-generated market suggestions
router.get('/suggestions', async (req, res) => {
  try {
    const count = parseInt(req.query.count as string) || 5;
    const category = req.query.category as string | undefined;

    const suggestions = await generateMarketSuggestions(count, category);
    res.json(suggestions);
  } catch (error) {
    console.error('Error generating suggestions:', error);
    res.status(500).json({ error: 'Failed to generate suggestions' });
  }
});

// Get trending topics
router.get('/trending-topics', async (req, res) => {
  try {
    const topics = await generateTrendingTopics();
    res.json({ topics });
  } catch (error) {
    console.error('Error getting trending topics:', error);
    res.status(500).json({ error: 'Failed to get trending topics' });
  }
});

// Get similar markets for a given statement
router.post('/similar', async (req, res) => {
  try {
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
    res.status(500).json({ error: 'Failed to generate similar markets' });
  }
});

// Validate a market statement
router.post('/validate', async (req, res) => {
  try {
    const { statement } = req.body;

    if (!statement) {
      return res.status(400).json({ error: 'Statement required' });
    }

    const validation = await validateMarketStatement(statement);
    res.json(validation);
  } catch (error) {
    console.error('Error validating statement:', error);
    res.status(500).json({ error: 'Failed to validate statement' });
  }
});

export default router;
