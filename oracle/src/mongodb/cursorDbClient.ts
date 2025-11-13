import { EventId } from "@mysten/sui/client";
import { MongoDB } from "./index";
import { Collection } from "mongodb";

const CURSOR_COLLECTION = "cursor_tracker";

class CursorDbClient extends MongoDB {
  private cursorCollection: Collection;

  constructor() {
    super();
    this.cursorCollection = this.cursorDB.collection(CURSOR_COLLECTION);
  }

  getLatestCursor = async (eventType: string): Promise<EventId | undefined> => {
    const cursor = await this.cursorCollection.findOne({ id: eventType });
    if (cursor && cursor.eventSeq && cursor.txDigest) {
      return {
        eventSeq: cursor.eventSeq,
        txDigest: cursor.txDigest,
      };
    }
    return undefined;
  };

  saveLatestCursor = async (
    eventType: string,
    cursor: EventId
  ): Promise<void> => {
    const data = {
      eventSeq: cursor.eventSeq,
      txDigest: cursor.txDigest,
    };
    await this.cursorCollection.updateOne(
      { id: eventType },
      { $set: data },
      { upsert: true }
    );
  };
}

const cursorDbClient = new CursorDbClient();
export default cursorDbClient;
