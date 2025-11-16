import mongoose, { Document, Schema } from 'mongoose';

export interface IMarketSuggestion extends Document {
  statement: string;
  category: string;
  description: string;
  reasoning: string;
  suggestedDuration: number;
  estimatedProbability: number;
  trending: boolean;
  tags: string[];
  votes: {
    upvotes: number;
    downvotes: number;
    voters?: Array<{
      address: string;
      vote: 'up' | 'down';
    }>;
  };
  createdAt: Date;
  updatedAt: Date;
}

const MarketSuggestionSchema = new Schema<IMarketSuggestion>(
  {
    statement: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      required: true,
    },
    reasoning: {
      type: String,
      required: true,
    },
    suggestedDuration: {
      type: Number,
      required: true,
    },
    estimatedProbability: {
      type: Number,
      required: true,
    },
    trending: {
      type: Boolean,
      default: false,
    },
    tags: {
      type: [String],
      default: [],
    },
    votes: {
      upvotes: {
        type: Number,
        default: 0,
      },
      downvotes: {
        type: Number,
        default: 0,
      },
      voters: [
        {
          address: {
            type: String,
            required: true,
          },
          vote: {
            type: String,
            enum: ['up', 'down'],
            required: true,
          },
        },
      ],
    },
  },
  {
    timestamps: true,
  }
);

// Create indexes for better query performance
MarketSuggestionSchema.index({ createdAt: -1 });
MarketSuggestionSchema.index({ category: 1 });
MarketSuggestionSchema.index({ 'votes.upvotes': -1 });
MarketSuggestionSchema.index({ statement: 1 }, { unique: true });

export const MarketSuggestion = mongoose.model<IMarketSuggestion>(
  'MarketSuggestion',
  MarketSuggestionSchema
);
