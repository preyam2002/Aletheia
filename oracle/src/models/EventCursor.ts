import mongoose, { Schema, Document } from "mongoose";

export interface IEventCursor extends Document {
  eventType: string;
  eventSeq: string;
  txDigest: string;
}

const EventCursorSchema: Schema = new Schema({
  eventType: { type: String, required: true, unique: true, index: true },
  eventSeq: { type: String, required: true },
  txDigest: { type: String, required: true },
});

export default mongoose.model<IEventCursor>("EventCursor", EventCursorSchema, "oracle_event_cursors");
