import { EventId } from "@mysten/sui/client";
import EventCursor from "../models/EventCursor";

export class CursorClient {
  async getLatestCursor(eventType: string): Promise<EventId | undefined> {
    const cursor = await EventCursor.findOne({ eventType });
    if (cursor && cursor.eventSeq && cursor.txDigest) {
      return {
        eventSeq: cursor.eventSeq,
        txDigest: cursor.txDigest,
      };
    }
    return undefined;
  }

  async saveLatestCursor(eventType: string, cursor: EventId): Promise<void> {
    await EventCursor.updateOne(
      { eventType },
      {
        $set: {
          eventSeq: cursor.eventSeq,
          txDigest: cursor.txDigest,
        },
      },
      { upsert: true }
    );
  }
}



