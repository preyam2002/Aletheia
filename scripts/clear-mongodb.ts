#!/usr/bin/env ts-node
/**
 * Script to delete all documents from all collections in MongoDB
 * 
 * Usage:
 *   ts-node scripts/clear-mongodb.ts
 * 
 * This will:
 * 1. Connect to MongoDB using MONGODB_URI from environment
 * 2. List all collections
 * 3. Delete all documents from each collection
 * 4. Optionally drop collections entirely
 */

import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/aletheia";

async function clearMongoDB() {
  try {
    console.log("🔌 Connecting to MongoDB...");
    console.log(`   URI: ${MONGODB_URI.replace(/\/\/[^:]+:[^@]+@/, "//***:***@")}`);
    
    await mongoose.connect(MONGODB_URI);
    console.log("✅ Connected to MongoDB\n");

    const db = mongoose.connection.db;
    if (!db) {
      throw new Error("Database connection not available");
    }

    // Get all collections
    const collections = await db.listCollections().toArray();
    console.log(`📋 Found ${collections.length} collection(s):\n`);

    if (collections.length === 0) {
      console.log("ℹ️  No collections found. Database is already empty.");
      await mongoose.disconnect();
      return;
    }

    // Delete all documents from each collection
    for (const collection of collections) {
      const collectionName = collection.name;
      const collectionObj = db.collection(collectionName);
      
      // Count documents before deletion
      const countBefore = await collectionObj.countDocuments();
      
      if (countBefore === 0) {
        console.log(`⏭️  ${collectionName}: Already empty`);
        continue;
      }

      // Delete all documents
      const result = await collectionObj.deleteMany({});
      console.log(`🗑️  ${collectionName}: Deleted ${result.deletedCount} document(s)`);
    }

    console.log("\n✅ All documents deleted successfully!");
    
    // Optionally drop collections (uncomment if you want to remove collections entirely)
    // console.log("\n🗑️  Dropping collections...");
    // for (const collection of collections) {
    //   await db.collection(collection.name).drop();
    //   console.log(`   Dropped collection: ${collection.name}`);
    // }

    await mongoose.disconnect();
    console.log("\n👋 Disconnected from MongoDB");
  } catch (error) {
    console.error("❌ Error:", error);
    if (error instanceof Error) {
      console.error(`   ${error.message}`);
    }
    process.exit(1);
  }
}

// Run the script
clearMongoDB();

