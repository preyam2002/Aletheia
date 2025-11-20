import mongoose, { Document, Schema } from "mongoose";

export interface IUser extends Document {
  address: string; // wallet address
  username?: string;
  referralCode?: string; // unique referral code
  referralEarnings?: number; // total earnings from referrals
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    address: { type: String, required: true, unique: true, index: true },
    username: { type: String },
    referralCode: { type: String, unique: true, sparse: true, index: true },
    referralEarnings: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>("User", UserSchema);

