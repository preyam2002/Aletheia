import { EventId } from "@mysten/sui/client";
import EventCursor from "../models/EventCursor";

class CursorDbClient {
  getLatestCursor = async (eventType: string): Promise<EventId | undefined> => {
    try {
      const cursor = await EventCursor.findOne({ eventType });
      if (cursor && cursor.eventSeq && cursor.txDigest) {
        return {
          eventSeq: cursor.eventSeq,
          txDigest: cursor.txDigest,
        };
      }
    } catch (error) {
      console.error(`❌ Error fetching cursor for ${eventType}:`, error);
    }
    return undefined;
  };

  saveLatestCursor = async (
    eventType: string,
    cursor: EventId
  ): Promise<void> => {
    try {
      await EventCursor.findOneAndUpdate(
        { eventType },
        {
          eventSeq: cursor.eventSeq,
          txDigest: cursor.txDigest,
        },
        { upsert: true, new: true }
      );
    } catch (error) {
      console.error(`❌ Error saving cursor for ${eventType}:`, error);
    }
  };
}

const cursorDbClient = new CursorDbClient();
export default cursorDbClient;
