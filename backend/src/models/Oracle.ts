import mongoose, { Schema, Document } from 'mongoose';

export interface IOracle extends Document {
  oracleId: string;
  name: string;
  type: 'ai' | 'admin' | 'hybrid';
  address: string; // SUI wallet address
  description?: string;
  aiModel?: string; // e.g., "GPT-4", "Claude", "Gemini"
  apiEndpoint?: string; // For AI oracles
  isActive: boolean;
  trustScore: number; // 0-100 based on accuracy
  totalResolutions: number;
  correctResolutions: number;
  accuracyRate: number; // Calculated percentage
  averageResponseTime: number; // In seconds
  specializations: string[]; // Categories they excel in
  adminUser?: {
    userId: string;
    email?: string;
    role: 'super_admin' | 'oracle_admin' | 'market_creator';
  };
  permissions: {
    canResolveMarkets: boolean;
    canDecryptOrders: boolean;
    canCreateMarkets: boolean;
    canManageOracles: boolean;
  };
  stakes: {
    amount: number; // SUI staked for accountability
    lockedUntil?: Date;
  };
  metrics: {
    totalFeesEarned: number;
    totalMarketsResolved: number;
    averageConfidence: number;
    lastActiveAt?: Date;
  };
  onChain?: {
    oracleReputationId?: string; // On-chain OracleReputation object ID
    registeredOnChain: boolean;
    lastSyncedAt?: Date;
    reputationScore?: number; // On-chain reputation score (0-100)
    calibrationScore?: number; // On-chain calibration score (0-100)
  };
  createdAt: Date;
  updatedAt: Date;
}

const OracleSchema = new Schema<IOracle>(
  {
    oracleId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ['ai', 'admin', 'hybrid'],
      required: true,
    },
    address: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    description: String,
    aiModel: String,
    apiEndpoint: String,
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    trustScore: {
      type: Number,
      default: 100,
      min: 0,
      max: 100,
    },
    totalResolutions: {
      type: Number,
      default: 0,
    },
    correctResolutions: {
      type: Number,
      default: 0,
    },
    accuracyRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    averageResponseTime: {
      type: Number,
      default: 0,
    },
    specializations: [String],
    adminUser: {
      userId: String,
      email: String,
      role: {
        type: String,
        enum: ['super_admin', 'oracle_admin', 'market_creator'],
      },
    },
    permissions: {
      canResolveMarkets: { type: Boolean, default: true },
      canDecryptOrders: { type: Boolean, default: true },
      canCreateMarkets: { type: Boolean, default: false },
      canManageOracles: { type: Boolean, default: false },
    },
    stakes: {
      amount: { type: Number, default: 0 },
      lockedUntil: Date,
    },
    metrics: {
      totalFeesEarned: { type: Number, default: 0 },
      totalMarketsResolved: { type: Number, default: 0 },
      averageConfidence: { type: Number, default: 0 },
      lastActiveAt: Date,
    },
    onChain: {
      oracleReputationId: String,
      registeredOnChain: { type: Boolean, default: false },
      lastSyncedAt: Date,
      reputationScore: Number,
      calibrationScore: Number,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes
OracleSchema.index({ type: 1, isActive: 1 });
OracleSchema.index({ 'adminUser.userId': 1 });
OracleSchema.index({ trustScore: -1 });

// Calculate accuracy rate on save
OracleSchema.pre('save', function (next) {
  if (this.totalResolutions > 0) {
    this.accuracyRate = (this.correctResolutions / this.totalResolutions) * 100;
  }
  next();
});

export const Oracle = mongoose.model<IOracle>('Oracle', OracleSchema);
