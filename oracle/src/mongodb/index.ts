import mongoose from "mongoose";
import dotenv from "dotenv";
import { getConfig } from "../utils/config";
import { logger } from "../utils/logger";

dotenv.config();

export class MongoDB {
  constructor() {
    // Mongoose handles connection state internally
    // Note: bufferTimeoutMS is set in oracle/src/index.ts before any models are imported
  }

  async connect(): Promise<void> {
    try {
      const config = getConfig();
      const mongoUri = config.mongodbUri;
      
      logger.info("📦 Connecting to MongoDB via Mongoose...");
      logger.verbose(`   URI: ${mongoUri.replace(/\/\/[^:]+:[^@]+@/, "//***:***@")}`); // Hide credentials in logs
      
      await mongoose.connect(mongoUri, {
        serverSelectionTimeoutMS: 5000, // Fail fast if server selection fails
        socketTimeoutMS: 45000, // Close sockets after 45s of inactivity
      });
      
      // Wait for connection to be ready
      if (mongoose.connection.readyState !== 1) {
        await new Promise<void>((resolve, reject) => {
          mongoose.connection.once("connected", () => resolve());
          mongoose.connection.once("error", reject);
          setTimeout(() => reject(new Error("Connection timeout")), 5000);
        });
      }
      
      logger.info("✅ Successfully connected to MongoDB!");
      logger.verbose(`   Database: ${mongoose.connection.db?.databaseName || "unknown"}`);
    } catch (e) {
      logger.error("❌ Error connecting to MongoDB:", e);
      if (e instanceof Error) {
        logger.error(`   Error message: ${e.message}`);
        logger.error(`   Make sure MongoDB is running and MONGODB_URI is correct`);
      }
      throw e;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await mongoose.disconnect();
      logger.info("📦 Disconnected from MongoDB");
    } catch (e) {
      logger.error("❌ Error disconnecting from MongoDB:", e);
    }
  }

  isConnected(): boolean {
    return mongoose.connection.readyState === 1;
  }

  async waitForConnection(timeoutMs: number = 5000): Promise<void> {
    if (this.isConnected()) {
      return;
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`MongoDB connection timeout after ${timeoutMs}ms`));
      }, timeoutMs);

      mongoose.connection.once("connected", () => {
        clearTimeout(timeout);
        resolve();
      });

      mongoose.connection.once("error", (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });
  }
}

const mongoDB = new MongoDB();
export default mongoDB;
