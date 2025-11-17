import mongoose from 'mongoose';
import { beforeAll, afterAll, beforeEach } from '@jest/globals';

// Setup for all tests
beforeAll(async () => {
  // Skip database setup for API integration tests
  // These tests only test route handlers, not database operations
  console.log('Test environment initialized (database connection skipped for API tests)');
}, 10000);

// Cleanup after all tests
afterAll(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}, 10000);

// Clear collections before each test (optional)
beforeEach(async () => {
  // Skip for API integration tests
}, 5000);
