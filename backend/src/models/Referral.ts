import mongoose, { Document, Schema } from 'mongoose';

export interface IReferral extends Document {
  referrer: string; // wallet address of the referrer
  referee: string; // wallet address of the referred user
  referralCode: string; // unique code used
  status: 'pending' | 'active' | 'claimed';
  rewards: {
    referrerEarned: number; // SUI earned by referrer
    refereeEarned: number; // SUI earned by referee
  };
  refereeFirstTrade?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ReferralSchema = new Schema<IReferral>(
  {
    referrer: { type: String, required: true, index: true },
    referee: { type: String, required: true, index: true },
    referralCode: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'active', 'claimed'],
      default: 'pending',
    },
    rewards: {
      referrerEarned: { type: Number, default: 0 },
      refereeEarned: { type: Number, default: 0 },
    },
    refereeFirstTrade: { type: Date },
  },
  { timestamps: true }
);

// Compound indexes
ReferralSchema.index({ referrer: 1, createdAt: -1 });
ReferralSchema.index({ referee: 1 }, { unique: true }); // Each user can only be referred once
ReferralSchema.index({ referralCode: 1 });

export const Referral = mongoose.model<IReferral>('Referral', ReferralSchema);
