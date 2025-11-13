import mongoose, { Schema, Document } from 'mongoose';

export interface IProbabilitySnapshot extends Document {
  marketId: string;
  timestamp: number;
  probabilityYes: number;
  qYes: number;
  qNo: number;
}

const ProbabilitySnapshotSchema: Schema = new Schema({
  marketId: { type: String, required: true, index: true },
  timestamp: { type: Number, required: true },
  probabilityYes: { type: Number, required: true },
  qYes: { type: Number, required: true },
  qNo: { type: Number, required: true },
});

ProbabilitySnapshotSchema.index({ marketId: 1, timestamp: 1 });

export default mongoose.model<IProbabilitySnapshot>(
  'ProbabilitySnapshot',
  ProbabilitySnapshotSchema
);
