import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

export class MongoDB {
  constructor() {
    // Mongoose handles connection state internally
  }

  async connect(): Promise<void> {
    try {
      const mongoUri =
        process.env.MONGODB_URI || "mongodb://localhost:27017/aletheia";
      
      console.log("📦 Connecting to MongoDB via Mongoose...");
      await mongoose.connect(mongoUri);
      console.log("✅ Successfully connected to MongoDB!");
    } catch (e) {
      console.error("❌ Error connecting to MongoDB:", e);
      throw e;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await mongoose.disconnect();
      console.log("📦 Disconnected from MongoDB");
    } catch (e) {
      console.error("❌ Error disconnecting from MongoDB:", e);
    }
  }
}

const mongoDB = new MongoDB();
export default mongoDB;
