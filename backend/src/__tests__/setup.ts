// Test setup file
import mongoose from 'mongoose';

// Mock environment variables
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/aletheia-test';
process.env.PACKAGE_ID = process.env.PACKAGE_ID || '0xtest';
process.env.SUI_RPC_URL = process.env.SUI_RPC_URL || 'https://fullnode.testnet.sui.io:443';

// Clean up after all tests
afterAll(async () => {
  await mongoose.connection.close();
});





