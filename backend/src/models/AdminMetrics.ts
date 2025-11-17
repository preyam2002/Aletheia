import mongoose, { Schema, Document } from 'mongoose';

export interface ILiquidityProvision {
  marketId: string;
  marketStatement: string;
  amount: number; // In SUI
  providedAt: Date;
  currentValue: number;
  profitLoss: number;
  isWithdrawn: boolean;
  withdrawnAt?: Date;
}

export interface ITradingFee {
  marketId: string;
  feeAmount: number;
  collectedAt: Date;
  transactionDigest: string;
}

export interface IAdminMetrics extends Document {
  adminAddress: string;
  adminName: string;
  role: 'super_admin' | 'oracle_admin' | 'market_creator';

  // Liquidity metrics
  totalLiquidityProvided: number;
  activeLiquidity: number;
  liquidityProvisions: ILiquidityProvision[];

  // P&L metrics
  totalProfitLoss: number;
  realizedProfitLoss: number;
  unrealizedProfitLoss: number;

  // Fee metrics
  totalFeesGenerated: number;
  tradingFees: ITradingFee[];
  feesCollectedThisMonth: number;
  feesCollectedThisYear: number;

  // Market creation metrics
  marketsCreated: number;
  activeMarkets: number;
  resolvedMarkets: number;
  totalVolumeGenerated: number;

  // Oracle metrics (if admin is also oracle)
  oracleStats?: {
    totalResolutions: number;
    correctResolutions: number;
    accuracyRate: number;
    averageResponseTime: number;
    feesEarnedAsOracle: number;
  };

  // Performance metrics
  monthlyStats: {
    month: string; // YYYY-MM format
    liquidityProvided: number;
    feesGenerated: number;
    marketsCreated: number;
    profitLoss: number;
  }[];

  // Risk metrics
  riskMetrics: {
    maxDrawdown: number;
    sharpeRatio: number;
    winRate: number;
    averageWinAmount: number;
    averageLossAmount: number;
  };

  createdAt: Date;
  updatedAt: Date;
}

const LiquidityProvisionSchema = new Schema<ILiquidityProvision>({
  marketId: { type: String, required: true },
  marketStatement: { type: String, required: true },
  amount: { type: Number, required: true },
  providedAt: { type: Date, default: Date.now },
  currentValue: { type: Number, required: true },
  profitLoss: { type: Number, default: 0 },
  isWithdrawn: { type: Boolean, default: false },
  withdrawnAt: Date,
});

const TradingFeeSchema = new Schema<ITradingFee>({
  marketId: { type: String, required: true },
  feeAmount: { type: Number, required: true },
  collectedAt: { type: Date, default: Date.now },
  transactionDigest: { type: String, required: true },
});

const AdminMetricsSchema = new Schema<IAdminMetrics>(
  {
    adminAddress: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    adminName: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['super_admin', 'oracle_admin', 'market_creator'],
      required: true,
    },

    // Liquidity
    totalLiquidityProvided: { type: Number, default: 0 },
    activeLiquidity: { type: Number, default: 0 },
    liquidityProvisions: [LiquidityProvisionSchema],

    // P&L
    totalProfitLoss: { type: Number, default: 0 },
    realizedProfitLoss: { type: Number, default: 0 },
    unrealizedProfitLoss: { type: Number, default: 0 },

    // Fees
    totalFeesGenerated: { type: Number, default: 0 },
    tradingFees: [TradingFeeSchema],
    feesCollectedThisMonth: { type: Number, default: 0 },
    feesCollectedThisYear: { type: Number, default: 0 },

    // Markets
    marketsCreated: { type: Number, default: 0 },
    activeMarkets: { type: Number, default: 0 },
    resolvedMarkets: { type: Number, default: 0 },
    totalVolumeGenerated: { type: Number, default: 0 },

    // Oracle stats
    oracleStats: {
      totalResolutions: { type: Number, default: 0 },
      correctResolutions: { type: Number, default: 0 },
      accuracyRate: { type: Number, default: 0 },
      averageResponseTime: { type: Number, default: 0 },
      feesEarnedAsOracle: { type: Number, default: 0 },
    },

    // Monthly stats
    monthlyStats: [
      {
        month: String,
        liquidityProvided: Number,
        feesGenerated: Number,
        marketsCreated: Number,
        profitLoss: Number,
      },
    ],

    // Risk metrics
    riskMetrics: {
      maxDrawdown: { type: Number, default: 0 },
      sharpeRatio: { type: Number, default: 0 },
      winRate: { type: Number, default: 0 },
      averageWinAmount: { type: Number, default: 0 },
      averageLossAmount: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
AdminMetricsSchema.index({ adminAddress: 1 });
AdminMetricsSchema.index({ role: 1 });
AdminMetricsSchema.index({ totalFeesGenerated: -1 });

export const AdminMetrics = mongoose.model<IAdminMetrics>(
  'AdminMetrics',
  AdminMetricsSchema
);
