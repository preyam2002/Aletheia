#!/usr/bin/env node
/**
 * Setup script for E2E tests
 * Helps configure the test environment
 */

import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { fromHex } from '@mysten/sui/utils';
import dotenv from 'dotenv';
import { join } from 'path';

dotenv.config({ path: join(process.cwd(), '.env') });

const NETWORK = (process.env.SUI_NETWORK as 'testnet' | 'mainnet' | 'devnet') || 'testnet';
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID || '';

async function findTreasury() {
  if (!PACKAGE_ID) {
    console.error('❌ PACKAGE_ID not set in .env');
    return;
  }

  console.log('🔍 Searching for MarketTokenTreasury...\n');

  const _suiClient = new SuiClient({ url: RPC_URL });
  const treasuryType = `${PACKAGE_ID}::market_tokens::MarketTokenTreasury`;

  // Try to find treasury by querying the package's published objects
  // Note: This is a simplified approach - in practice you'd query owned objects
  console.log(`Treasury Type: ${treasuryType}\n`);
  console.log('To find the Treasury ID:');
  console.log('1. Check the deployment transaction output');
  console.log('2. Use Sui Explorer: https://suiscan.xyz/' + NETWORK + '/object/' + PACKAGE_ID);
  console.log('3. Query objects owned by the deployer address\n');
  
  console.log('Example CLI command:');
  console.log('sui client objects --json | grep -A 5 MarketTokenTreasury\n');
}

async function checkBalance() {
  if (!process.env.SUI_TEST_PRIVATE_KEY) {
    console.log('⚠️  SUI_TEST_PRIVATE_KEY not set');
    console.log('Generate one with: sui keytool export <address>');
    return;
  }

  try {
    const keypair = Ed25519Keypair.fromSecretKey(fromHex(process.env.SUI_TEST_PRIVATE_KEY));
    const address = keypair.toSuiAddress();
    const _suiClient = new SuiClient({ url: RPC_URL });
    
    const coins = await _suiClient.getCoins({
      owner: address,
      coinType: '0x2::sui::SUI',
    });
    
    const balance = coins.data.reduce((sum, coin) => sum + BigInt(coin.balance || 0), 0n);
    const balanceSui = Number(balance) / 1e9;
    
    console.log(`💰 Test wallet balance: ${balanceSui} SUI`);
    console.log(`   Address: ${address}\n`);
    
    if (balanceSui < 0.5) {
      console.log('⚠️  Low balance! You need at least 0.5 SUI for testing.');
      console.log('Request testnet tokens: https://discord.com/channels/916379725201563759/971488439931392130\n');
    }
  } catch (error) {
    console.error('Error checking balance:', error);
  }
}

async function main() {
  console.log('🔧 Aletheia E2E Test Setup\n');
  console.log('==========================\n');
  
  await findTreasury();
  await checkBalance();
  
  console.log('✅ Setup check complete!');
  console.log('\nNext steps:');
  console.log('1. Set TREASURY_ID in .env (if not already set)');
  console.log('2. Ensure SUI_TEST_PRIVATE_KEY is set');
  console.log('3. Ensure test wallet has sufficient SUI');
  console.log('4. Run: npm run test:market\n');
}

main().catch(console.error);

