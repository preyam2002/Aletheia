import { Db, MongoClient } from 'mongodb';

const CURSOR_DB_NAME = 'aletheia_cursor_tracker';

export class MongoDB {
  private client: MongoClient;
  protected cursorDB: Db;

  constructor() {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/aletheia';
    this.client = new MongoClient(mongoUri);
    this.cursorDB = this.client.db(CURSOR_DB_NAME);
  }

  async connect(): Promise<void> {
    try {
      console.log('📦 Connecting to MongoDB for cursor storage...');
      await this.client.connect();
      await this.client.db('admin').command({ ping: 1 });
      console.log('✅ Successfully connected to MongoDB!');
    } catch (e) {
      console.error('❌ Error connecting to MongoDB:', e);
      throw e;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.client.close();
      console.log('📦 Disconnected from MongoDB');
    } catch (e) {
      console.error('❌ Error disconnecting from MongoDB:', e);
    }
  }
}

const mongoDB = new MongoDB();
export default mongoDB;




