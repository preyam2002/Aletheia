import mongoose, { Document, Schema } from 'mongoose';

export interface IActivity extends Document {
  trader: string; // wallet address
  type: 'trade' | 'market_created' | 'position_closed' | 'comment' | 'follow';
  marketId?: string;
  marketStatement?: string;
  details: {
    position?: 'YES' | 'NO';
    shares?: number;
    cost?: number;
    profit?: number;
    followedUser?: string;
    commentText?: string;
  };
  timestamp: Date;
}

const ActivitySchema = new Schema<IActivity>(
  {
    trader: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: ['trade', 'market_created', 'position_closed', 'comment', 'follow'],
      required: true,
    },
    marketId: { type: String, index: true },
    marketStatement: { type: String },
    details: {
      position: { type: String, enum: ['YES', 'NO'] },
      shares: { type: Number },
      cost: { type: Number },
      profit: { type: Number },
      followedUser: { type: String },
      commentText: { type: String },
    },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

// Compound indexes for efficient queries
ActivitySchema.index({ trader: 1, timestamp: -1 });
ActivitySchema.index({ timestamp: -1 });
ActivitySchema.index({ type: 1, timestamp: -1 });

export const Activity = mongoose.model<IActivity>('Activity', ActivitySchema);
