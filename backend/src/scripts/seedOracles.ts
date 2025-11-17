import mongoose from 'mongoose';
import { Oracle } from '../models/Oracle';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/aletheia';

// Sample oracle addresses (replace with actual Sui addresses)
const sampleOracles = [
  {
    name: 'GPT-4 Oracle',
    type: 'ai' as const,
    address: '0x0000000000000000000000000000000000000000000000000000000000000001',
    description: 'AI-powered oracle using GPT-4 for market resolution with advanced reasoning capabilities',
    aiModel: 'gpt-4',
    apiEndpoint: 'https://api.openai.com/v1/chat/completions',
    specializations: ['politics', 'technology', 'science', 'general'],
    permissions: {
      canResolveMarkets: true,
      canDecryptOrders: true,
      canCreateMarkets: false,
      canManageOracles: false,
    },
    stakes: {
      amount: 1000_000_000_000, // 1000 SUI
      lockedUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
    },
    isActive: true,
  },
  {
    name: 'Claude Oracle',
    type: 'ai' as const,
    address: '0x0000000000000000000000000000000000000000000000000000000000000002',
    description: 'AI oracle powered by Claude for nuanced market analysis and resolution',
    aiModel: 'claude-3-opus',
    apiEndpoint: 'https://api.anthropic.com/v1/messages',
    specializations: ['economics', 'sports', 'entertainment', 'general'],
    permissions: {
      canResolveMarkets: true,
      canDecryptOrders: true,
      canCreateMarkets: false,
      canManageOracles: false,
    },
    stakes: {
      amount: 1000_000_000_000, // 1000 SUI
      lockedUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    },
    isActive: true,
  },
  {
    name: 'Gemini Oracle',
    type: 'ai' as const,
    address: '0x0000000000000000000000000000000000000000000000000000000000000003',
    description: 'Google Gemini-powered oracle for comprehensive market resolution',
    aiModel: 'gemini-pro',
    apiEndpoint: 'https://generativelanguage.googleapis.com/v1/models/gemini-pro',
    specializations: ['technology', 'science', 'health', 'general'],
    permissions: {
      canResolveMarkets: true,
      canDecryptOrders: true,
      canCreateMarkets: false,
      canManageOracles: false,
    },
    stakes: {
      amount: 1000_000_000_000, // 1000 SUI
      lockedUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    },
    isActive: true,
  },
  {
    name: 'Super Admin Oracle',
    type: 'admin' as const,
    address: '0x0000000000000000000000000000000000000000000000000000000000000004',
    description: 'Primary admin oracle with full permissions for platform management',
    adminUser: {
      userId: '0x0000000000000000000000000000000000000000000000000000000000000004',
      name: 'Super Admin',
      role: 'super_admin',
    },
    specializations: ['general', 'governance', 'disputes'],
    permissions: {
      canResolveMarkets: true,
      canDecryptOrders: true,
      canCreateMarkets: true,
      canManageOracles: true,
    },
    stakes: {
      amount: 5000_000_000_000, // 5000 SUI
      lockedUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    },
    isActive: true,
  },
  {
    name: 'Hybrid Oracle Alpha',
    type: 'hybrid' as const,
    address: '0x0000000000000000000000000000000000000000000000000000000000000005',
    description: 'Hybrid oracle combining AI analysis with human oversight for critical resolutions',
    aiModel: 'gpt-4',
    apiEndpoint: 'https://api.openai.com/v1/chat/completions',
    adminUser: {
      userId: '0x0000000000000000000000000000000000000000000000000000000000000005',
      name: 'Oracle Operator',
      role: 'oracle_admin',
    },
    specializations: ['finance', 'crypto', 'defi', 'general'],
    permissions: {
      canResolveMarkets: true,
      canDecryptOrders: true,
      canCreateMarkets: false,
      canManageOracles: false,
    },
    stakes: {
      amount: 2000_000_000_000, // 2000 SUI
      lockedUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    },
    isActive: true,
  },
];

async function seedOracles() {
  try {
    console.log('🌱 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    console.log('\n🗑️  Clearing existing oracles...');
    await Oracle.deleteMany({});
    console.log('✅ Cleared existing oracles');

    console.log('\n🌱 Creating sample oracles...');
    for (const oracleData of sampleOracles) {
      const oracle = new Oracle(oracleData);
      await oracle.save();
      console.log(`✅ Created oracle: ${oracle.name} (${oracle.type})`);
      console.log(`   - Address: ${oracle.address}`);
      console.log(`   - Trust Score: ${oracle.trustScore}`);
      console.log(`   - Specializations: ${oracle.specializations.join(', ')}`);
    }

    console.log('\n📊 Oracle Summary:');
    const totalOracles = await Oracle.countDocuments();
    const aiOracles = await Oracle.countDocuments({ type: 'ai' });
    const adminOracles = await Oracle.countDocuments({ type: 'admin' });
    const hybridOracles = await Oracle.countDocuments({ type: 'hybrid' });
    const activeOracles = await Oracle.countDocuments({ isActive: true });

    console.log(`   Total Oracles: ${totalOracles}`);
    console.log(`   - AI Oracles: ${aiOracles}`);
    console.log(`   - Admin Oracles: ${adminOracles}`);
    console.log(`   - Hybrid Oracles: ${hybridOracles}`);
    console.log(`   Active Oracles: ${activeOracles}`);

    console.log('\n✅ Seeding completed successfully!');
    console.log('\n📝 Important: Update oracle addresses with actual Sui addresses before production use');
  } catch (error) {
    console.error('❌ Error seeding oracles:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB');
  }
}

// Run the seed function
seedOracles();
