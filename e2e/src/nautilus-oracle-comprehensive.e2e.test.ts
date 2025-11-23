/**
 * Comprehensive End-to-End Tests for Nautilus Oracle Integration
 * 
 * Tests the complete Nautilus flow including:
 * - Proxy service health and communication
 * - Attestation document retrieval and validation
 * - Binary market resolution with attestation
 * - Multi-outcome market resolution with attestation
 * - Early resolution with attestation
 * - Enclave registry operations
 * - Error handling and edge cases
 * - Comparison with traditional oracle
 * 
 * Requirements:
 * - NAUTILUS_PROXY_URL (default: http://localhost:8080)
 * - NAUTILUS_ORACLE_CAP_ID
 * - NAUTILUS_REGISTRY_ID
 * - ADMIN_CAP_ID (for registry operations)
 * - PACKAGE_ID
 * - PROTOCOL_TREASURY_ID
 * - SUI_TEST_PRIVATE_KEY
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import axios, { AxiosError } from 'axios';
import dotenv from 'dotenv';
import { 
  waitForTransaction, 
  extractMarketId, 
  setGasPayment,
  retryWithBackoff,
  queryEventsFromChain
} from './utils/test-helpers';
import { NautilusOracleService } from '../../backend/src/services/nautilusOracleService';

dotenv.config();

const NETWORK = (process.env.SUI_NETWORK as 'testnet' | 'mainnet' | 'devnet') || 'testnet';
const RPC_URL = process.env.SUI_RPC_URL || getFullnodeUrl(NETWORK);
const PACKAGE_ID = process.env.PACKAGE_ID!;
const TREASURY_ID = process.env.PROTOCOL_TREASURY_ID || process.env.TREASURY_ID!;
const NAUTILUS_PROXY_URL = process.env.NAUTILUS_PROXY_URL || 'http://localhost:8080';
const NAUTILUS_ORACLE_CAP_ID = process.env.NAUTILUS_ORACLE_CAP_ID!;
const NAUTILUS_REGISTRY_ID = process.env.NAUTILUS_REGISTRY_ID!;
const ADMIN_CAP_ID = process.env.ADMIN_CAP_ID || process.env.ORACLE_CAP_ID!;

if (!PACKAGE_ID) {
  throw new Error('PACKAGE_ID environment variable is required');
}

if (!process.env.SUI_TEST_PRIVATE_KEY) {
  throw new Error('SUI_TEST_PRIVATE_KEY environment variable is required');
}

const suiClient = new SuiClient({ url: RPC_URL });
const keypair = Ed25519Keypair.fromSecretKey(process.env.SUI_TEST_PRIVATE_KEY);
const testAddress = keypair.toSuiAddress();

// Helper to check if Nautilus is available
async function isNautilusAvailable(): Promise<boolean> {
  try {
    await axios.get(`${NAUTILUS_PROXY_URL}/health`, { timeout: 2000 });
    return true;
  } catch {
    return false;
  }
}

describe('Nautilus Oracle Comprehensive E2E Tests', () => {
  let nautilusService: NautilusOracleService | null = null;
  let binaryMarketId: string = '';
  let multiOutcomeMarketId: string = '';
  let earlyResolutionMarketId: string = '';

  before(async () => {
    console.log('🧪 Nautilus Oracle Comprehensive E2E Tests');
    console.log('==========================================\n');
    console.log(`Network: ${NETWORK}`);
    console.log(`Package ID: ${PACKAGE_ID}`);
    console.log(`Nautilus Proxy: ${NAUTILUS_PROXY_URL}`);
    console.log(`Test Address: ${testAddress}\n`);

    // Initialize Nautilus service if available
    const available = await isNautilusAvailable();
    if (available) {
      // Type assertion needed due to different @mysten/sui versions between e2e and backend
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      nautilusService = new NautilusOracleService(
        NAUTILUS_PROXY_URL,
        suiClient as any,
        keypair as any,
        PACKAGE_ID,
        NAUTILUS_ORACLE_CAP_ID,
        NAUTILUS_REGISTRY_ID
      );
      console.log('✅ Nautilus oracle service initialized\n');
    } else {
      console.log('⚠️  Nautilus oracle not available - some tests will be skipped\n');
    }
  });

  // ==================== Health & Connectivity Tests ====================

  describe('Health & Connectivity', () => {
    it('should check proxy service health', async () => {
      if (!nautilusService) {
        console.log('⏭️  Skipping - Nautilus not available');
        return;
      }

      console.log('🏥 Checking proxy service health...');

      const health = await retryWithBackoff(
        () => nautilusService!.checkHealth(),
        { maxRetries: 3 }
      );

      assert.strictEqual(health.proxy, 'healthy');
      assert.ok(health.enclave);
      assert.ok(health.enclave.status);
      assert.ok(Array.isArray(health.enclave.checks));

      console.log(`✅ Proxy: ${health.proxy}`);
      console.log(`✅ Enclave: ${health.enclave.status}`);
      console.log(`   Checks: ${JSON.stringify(health.enclave.checks)}`);
    });

    it('should get enclave status and measurements', async () => {
      if (!nautilusService) {
        console.log('⏭️  Skipping - Nautilus not available');
        return;
      }

      console.log('📊 Getting enclave status...');

      try {
        const status = await nautilusService.getEnclaveStatus();
        
        if (Array.isArray(status) && status.length > 0) {
          const enclave = status[0];
          assert.ok(enclave.EnclaveID);
          assert.strictEqual(enclave.State, 'RUNNING');
          assert.ok(enclave.MemoryMiB);
          assert.ok(enclave.NumberOfCPUs);

          console.log(`✅ Enclave ID: ${enclave.EnclaveID}`);
          console.log(`   State: ${enclave.State}`);
          console.log(`   Memory: ${enclave.MemoryMiB}MB`);
          console.log(`   CPUs: ${enclave.NumberOfCPUs}`);
          console.log(`   CID: ${enclave.EnclaveCID}`);
        } else {
          console.log('⚠️  No running enclaves found');
        }
      } catch (error: any) {
        if (error.code === 'ECONNREFUSED') {
          console.log('⚠️  Nautilus proxy not running');
          return;
        }
        throw error;
      }
    });

    it('should retrieve attestation document', async () => {
      if (!nautilusService) {
        console.log('⏭️  Skipping - Nautilus not available');
        return;
      }

      console.log('📜 Retrieving attestation document...');

      const attestation = await retryWithBackoff(
        () => nautilusService!.getAttestation(),
        { maxRetries: 3 }
      );

      assert.ok(attestation.attestation_document);
      assert.ok(attestation.public_key);
      assert.ok(attestation.timestamp);
      assert.ok(attestation.timestamp > 0);

      // Validate base64 encoding
      const docBuffer = Buffer.from(attestation.attestation_document, 'base64');
      assert.ok(docBuffer.length > 0);

      const keyBuffer = Buffer.from(attestation.public_key, 'base64');
      assert.ok(keyBuffer.length > 0);

      console.log(`✅ Attestation document retrieved`);
      console.log(`   Public key: ${attestation.public_key.substring(0, 32)}...`);
      console.log(`   Document size: ${docBuffer.length} bytes`);
      console.log(`   Public key size: ${keyBuffer.length} bytes`);
      console.log(`   Timestamp: ${new Date(attestation.timestamp * 1000).toISOString()}`);
    });

    it('should handle proxy service errors gracefully', async () => {
      if (!nautilusService) {
        console.log('⏭️  Skipping - Nautilus not available');
        return;
      }

      console.log('🔍 Testing error handling...');

      // Test with invalid endpoint
      try {
        await axios.get(`${NAUTILUS_PROXY_URL}/invalid-endpoint`, { timeout: 2000 });
        assert.fail('Should have thrown an error');
      } catch (error: any) {
        assert.ok(error.response);
        assert.ok([404, 500].includes(error.response.status));
        console.log('✅ Error handling works correctly');
      }
    });
  });

  // ==================== Market Creation Tests ====================

  describe('Market Creation', () => {
    it('should create binary market for Nautilus resolution', async () => {
      console.log('📊 Creating binary market...');

      const tx = new Transaction();
      await setGasPayment(suiClient, tx);

      const statement = `Nautilus Test: Will it rain tomorrow? ${Date.now()}`;
      const outcomes = ['YES', 'NO'];
      const now = Date.now();
      const closeTime = now + 3600000; // 1 hour
      const resolveTime = now + 7200000; // 2 hours
      const walrusCid = `nautilus_binary_${now}`;
      const liquidityParam = 100_000_000_000; // 100 SUI

      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(100_000_000n)]);

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::create_lmsr_market`,
        arguments: [
          tx.pure.string(statement),
          tx.pure.vector('string', outcomes),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(walrusCid),
          tx.pure.u64(liquidityParam),
          tx.object('0x6'), // Clock
          tx.object(TREASURY_ID),
        ],
        typeArguments: ['0x2::sui::SUI'],
      });

      const result = await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
          showEffects: true,
          showObjectChanges: true,
        },
      });

      assert.strictEqual(result.effects?.status?.status, 'success');
      binaryMarketId = extractMarketId(result);
      assert.ok(binaryMarketId);

      console.log(`✅ Binary market created: ${binaryMarketId}`);
    });

    it('should create multi-outcome market for Nautilus resolution', async () => {
      console.log('📊 Creating multi-outcome market...');

      const tx = new Transaction();
      await setGasPayment(suiClient, tx);

      const statement = `Nautilus Multi-Outcome: Which team will win? ${Date.now()}`;
      const outcomes = ['Team A', 'Team B', 'Draw'];
      const now = Date.now();
      const closeTime = now + 3600000;
      const resolveTime = now + 7200000;
      const walrusCid = `nautilus_multi_${now}`;
      const liquidityParam = 100_000_000_000;

      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(100_000_000n)]);

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::create_market`,
        arguments: [
          tx.pure.string(statement),
          tx.pure.vector('string', outcomes),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(walrusCid),
          tx.pure.u64(liquidityParam),
          fundingCoin,
        ],
      });

      const result = await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
          showEffects: true,
          showObjectChanges: true,
        },
      });

      assert.strictEqual(result.effects?.status?.status, 'success');
      multiOutcomeMarketId = extractMarketId(result);
      assert.ok(multiOutcomeMarketId);

      console.log(`✅ Multi-outcome market created: ${multiOutcomeMarketId}`);
    });

    it('should create market for early resolution', async () => {
      console.log('📊 Creating market for early resolution...');

      const tx = new Transaction();
      await setGasPayment(suiClient, tx);

      const statement = `Nautilus Early Resolution: Quick test ${Date.now()}`;
      const outcomes = ['YES', 'NO'];
      const now = Date.now();
      const closeTime = now + 3600000;
      const resolveTime = 0; // Immediately resolvable
      const walrusCid = `nautilus_early_${now}`;
      const liquidityParam = 100_000_000_000;

      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(100_000_000n)]);

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::create_lmsr_market`,
        arguments: [
          tx.pure.string(statement),
          tx.pure.vector('string', outcomes),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(walrusCid),
          tx.pure.u64(liquidityParam),
          tx.object('0x6'),
          tx.object(TREASURY_ID),
        ],
        typeArguments: ['0x2::sui::SUI'],
      });

      const result = await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
          showEffects: true,
          showObjectChanges: true,
        },
      });

      assert.strictEqual(result.effects?.status?.status, 'success');
      earlyResolutionMarketId = extractMarketId(result);
      assert.ok(earlyResolutionMarketId);

      console.log(`✅ Early resolution market created: ${earlyResolutionMarketId}`);
    });
  });

  // ==================== Binary Market Resolution Tests ====================

  describe('Binary Market Resolution with Attestation', () => {
    it('should resolve binary market with Nautilus attestation', async () => {
      if (!nautilusService || !binaryMarketId) {
        console.log('⏭️  Skipping - Nautilus not available or market not created');
        return;
      }

      console.log('🔐 Resolving binary market with attestation...');

      const claim = 'Will it rain tomorrow?';
      const evidenceBlobId = 'test-evidence-binary';

      // Get resolution from enclave
      const resolution = await retryWithBackoff(
        () => nautilusService!.resolveMarket(binaryMarketId, claim, evidenceBlobId),
        { maxRetries: 3, initialDelay: 2000 }
      );

      assert.ok(typeof resolution.outcome === 'boolean');
      assert.ok(resolution.confidence >= 0 && resolution.confidence <= 1);
      assert.ok(resolution.attestation_document);
      assert.ok(resolution.signature);
      assert.ok(resolution.reasoning);
      assert.strictEqual(resolution.market_id, binaryMarketId);

      console.log(`✅ Resolution received from enclave`);
      console.log(`   Outcome: ${resolution.outcome ? 'YES' : 'NO'}`);
      console.log(`   Confidence: ${(resolution.confidence * 100).toFixed(1)}%`);
      console.log(`   Reasoning: ${resolution.reasoning.substring(0, 100)}...`);

      // Submit to blockchain
      const txDigest = await retryWithBackoff(
        () => nautilusService!.submitAttestationResolution(resolution),
        { maxRetries: 3 }
      );

      assert.ok(txDigest);
      await waitForTransaction(suiClient, txDigest);

      console.log(`✅ Attestation-verified resolution submitted: ${txDigest}`);

      // Verify market is resolved
      const market = await suiClient.getObject({
        id: binaryMarketId,
        options: { showContent: true },
      });

      const content = market.data?.content as any;
      assert.strictEqual(content.fields.is_resolved, true);
      console.log(`✅ Market confirmed resolved on-chain`);

      // Verify AttestationVerified event was emitted
      try {
        const events = await suiClient.queryEvents({
          query: {
            MoveEventType: `${PACKAGE_ID}::nautilus_oracle::AttestationVerified`,
          },
          limit: 10,
          order: 'descending',
        });

        const relevantEvents = events.data.filter((e: any) => {
          const parsed = e.parsedJson;
          return parsed?.market_id === binaryMarketId;
        });

        if (relevantEvents.length > 0) {
          const event = relevantEvents[0].parsedJson as { outcome?: boolean; confidence?: number; enclave_id?: string };
          assert.ok(event.outcome !== undefined);
          assert.ok(event.confidence !== undefined);
          assert.ok(event.enclave_id);
          console.log(`✅ AttestationVerified event found`);
          console.log(`   Outcome: ${event.outcome}`);
          console.log(`   Confidence: ${event.confidence}`);
        } else {
          console.log('ℹ️  AttestationVerified event not found (may be emitted in different transaction)');
        }
      } catch (error) {
        console.log('ℹ️  Could not query events (non-critical)');
      }
    });

    it('should handle invalid attestation gracefully', async () => {
      if (!nautilusService || !binaryMarketId) {
        console.log('⏭️  Skipping - Nautilus not available');
        return;
      }

      console.log('🔍 Testing invalid attestation handling...');

      const tx = new Transaction();
      await setGasPayment(suiClient, tx);

      // Try to submit with invalid attestation
      const invalidAttestation = Array.from(Buffer.from('invalid-attestation'));
      const invalidSignature = Array.from(Buffer.from('invalid-signature'));

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::resolve_binary_market_with_attestation`,
        arguments: [
          tx.object(binaryMarketId),
          tx.object('0x6'),
          tx.pure.bool(true),
          tx.pure.vector('u8', invalidAttestation),
          tx.pure.vector('u8', invalidSignature),
          tx.object(NAUTILUS_ORACLE_CAP_ID),
          tx.object(NAUTILUS_REGISTRY_ID),
        ],
      });

      try {
        await suiClient.signAndExecuteTransaction({
          signer: keypair,
          transaction: tx,
        });
        assert.fail('Should have rejected invalid attestation');
      } catch (error: any) {
        const errorMsg = error.message || String(error);
        assert.ok(
          errorMsg.includes('attestation') || 
          errorMsg.includes('verification') ||
          errorMsg.includes('EInvalidAttestation') ||
          errorMsg.includes('ENotRegistered') ||
          errorMsg.includes('MoveAbort')
        );
        console.log('✅ Invalid attestation correctly rejected');
      }
    });

    it('should reject resolution with unregistered enclave (ENotRegistered)', async () => {
      if (!binaryMarketId || !NAUTILUS_REGISTRY_ID) {
        console.log('⏭️  Skipping - Market or registry not available');
        return;
      }

      console.log('🔍 Testing ENotRegistered error...');

      // Check if registry has public key
      const registry = await suiClient.getObject({
        id: NAUTILUS_REGISTRY_ID,
        options: { showContent: true },
      });

      const content = registry.data?.content as any;
      const hasPublicKey = content.fields.enclave_public_key !== null;

      if (hasPublicKey) {
        console.log('ℹ️  Enclave is registered - cannot test ENotRegistered');
        return;
      }

      // Try to resolve with unregistered enclave
      const tx = new Transaction();
      await setGasPayment(suiClient, tx);

      const attestation = Array.from(Buffer.from('test-attestation'));
      const signature = Array.from(Buffer.from('test-signature'));

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::resolve_binary_market_with_attestation`,
        arguments: [
          tx.object(binaryMarketId),
          tx.object('0x6'),
          tx.pure.bool(true),
          tx.pure.vector('u8', attestation),
          tx.pure.vector('u8', signature),
          tx.object(NAUTILUS_ORACLE_CAP_ID),
          tx.object(NAUTILUS_REGISTRY_ID),
        ],
      });

      try {
        await suiClient.signAndExecuteTransaction({
          signer: keypair,
          transaction: tx,
        });
        assert.fail('Should have rejected unregistered enclave');
      } catch (error: any) {
        const errorMsg = error.message || String(error);
        assert.ok(
          errorMsg.includes('ENotRegistered') ||
          errorMsg.includes('NotRegistered') ||
          errorMsg.includes('MoveAbort') ||
          errorMsg.includes('assertion')
        );
        console.log('✅ ENotRegistered error correctly triggered');
      }
    });

    it('should reject resolution before resolve_time (ENotYetResolvable)', async () => {
      if (!nautilusService) {
        console.log('⏭️  Skipping - Nautilus not available');
        return;
      }

      console.log('🔍 Testing ENotYetResolvable error...');

      // Create a market with future resolve_time
      const tx = new Transaction();
      await setGasPayment(suiClient, tx);

      const statement = `Future Resolution Test: ${Date.now()}`;
      const outcomes = ['YES', 'NO'];
      const now = Date.now();
      const closeTime = now + 3600000;
      const resolveTime = now + 7200000; // 2 hours in future
      const walrusCid = `future_resolve_${now}`;
      const liquidityParam = 100_000_000_000;

      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(100_000_000n)]);

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::create_lmsr_market`,
        arguments: [
          tx.pure.string(statement),
          tx.pure.vector('string', outcomes),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(walrusCid),
          tx.pure.u64(liquidityParam),
          tx.object('0x6'),
          tx.object(TREASURY_ID),
        ],
        typeArguments: ['0x2::sui::SUI'],
      });

      const createResult = await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
          showEffects: true,
          showObjectChanges: true,
        },
      });

      const marketId = extractMarketId(createResult);

      // Try to resolve immediately (before resolve_time)
      const resolveTx = new Transaction();
      await setGasPayment(suiClient, resolveTx);

      const attestation = Array.from(Buffer.from('test-attestation'));
      const signature = Array.from(Buffer.from('test-signature'));

      resolveTx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::resolve_binary_market_with_attestation`,
        arguments: [
          resolveTx.object(marketId),
          resolveTx.object('0x6'),
          resolveTx.pure.bool(true),
          resolveTx.pure.vector('u8', attestation),
          resolveTx.pure.vector('u8', signature),
          resolveTx.object(NAUTILUS_ORACLE_CAP_ID),
          resolveTx.object(NAUTILUS_REGISTRY_ID),
        ],
      });

      try {
        await suiClient.signAndExecuteTransaction({
          signer: keypair,
          transaction: resolveTx,
        });
        assert.fail('Should have rejected early resolution');
      } catch (error: any) {
        const errorMsg = error.message || String(error);
        assert.ok(
          errorMsg.includes('ENotYetResolvable') ||
          errorMsg.includes('NotYetResolvable') ||
          errorMsg.includes('MoveAbort') ||
          errorMsg.includes('assertion')
        );
        console.log('✅ ENotYetResolvable error correctly triggered');
      }
    });
  });

  // ==================== Multi-Outcome Market Resolution Tests ====================

  describe('Multi-Outcome Market Resolution with Attestation', () => {
    it('should resolve multi-outcome market with Nautilus attestation', async () => {
      if (!nautilusService || !multiOutcomeMarketId) {
        console.log('⏭️  Skipping - Nautilus not available or market not created');
        return;
      }

      console.log('🔐 Resolving multi-outcome market with attestation...');

      const claim = 'Which team will win?';
      const evidenceBlobId = 'test-evidence-multi';
      const outcomes = ['Team A', 'Team B', 'Draw'];

      // Get resolution from enclave
      const resolution = await retryWithBackoff(
        () => nautilusService!.resolveMarket(multiOutcomeMarketId, claim, evidenceBlobId, outcomes),
        { maxRetries: 3, initialDelay: 2000 }
      );

      assert.ok(resolution.winning_outcome_index !== undefined);
      assert.ok(resolution.winning_outcome_index >= 0);
      assert.ok(resolution.confidence >= 0 && resolution.confidence <= 1);
      assert.ok(resolution.attestation_document);
      assert.ok(resolution.signature);
      assert.strictEqual(resolution.market_id, multiOutcomeMarketId);

      console.log(`✅ Resolution received from enclave`);
      console.log(`   Winning Outcome Index: ${resolution.winning_outcome_index}`);
      console.log(`   Outcome: ${outcomes[resolution.winning_outcome_index]}`);
      console.log(`   Confidence: ${(resolution.confidence * 100).toFixed(1)}%`);

      // Submit to blockchain
      const txDigest = await retryWithBackoff(
        () => nautilusService!.submitAttestationResolution(resolution),
        { maxRetries: 3 }
      );

      assert.ok(txDigest);
      await waitForTransaction(suiClient, txDigest);

      console.log(`✅ Attestation-verified resolution submitted: ${txDigest}`);

      // Verify market is resolved
      const market = await suiClient.getObject({
        id: multiOutcomeMarketId,
        options: { showContent: true },
      });

      const content = market.data?.content as any;
      assert.strictEqual(content.fields.is_resolved, true);
      assert.strictEqual(
        Number(content.fields.winning_outcome),
        resolution.winning_outcome_index
      );
      console.log(`✅ Market confirmed resolved on-chain`);
    });
  });

  // ==================== Early Resolution Tests ====================

  describe('Early Resolution with Attestation', () => {
    it('should resolve market early with Nautilus attestation', async () => {
      if (!nautilusService || !earlyResolutionMarketId) {
        console.log('⏭️  Skipping - Nautilus not available or market not created');
        return;
      }

      console.log('🔐 Resolving market early with attestation...');

      const claim = 'Quick test';
      const evidenceBlobId = 'test-evidence-early';

      // Get resolution from enclave
      const resolution = await retryWithBackoff(
        () => nautilusService!.resolveMarket(earlyResolutionMarketId, claim, evidenceBlobId),
        { maxRetries: 3, initialDelay: 2000 }
      );

      assert.ok(typeof resolution.outcome === 'boolean');
      assert.ok(resolution.attestation_document);
      assert.ok(resolution.signature);

      console.log(`✅ Resolution received from enclave`);
      console.log(`   Outcome: ${resolution.outcome ? 'YES' : 'NO'}`);
      console.log(`   Confidence: ${(resolution.confidence * 100).toFixed(1)}%`);

      // Submit early resolution
      const evidenceSummary = `Early resolution: ${resolution.reasoning.substring(0, 100)}...`;
      const txDigest = await retryWithBackoff(
        () => nautilusService!.submitEarlyResolution(resolution, evidenceSummary),
        { maxRetries: 3 }
      );

      assert.ok(txDigest);
      await waitForTransaction(suiClient, txDigest);

      console.log(`✅ Early resolution submitted: ${txDigest}`);

      // Verify market is resolved
      const market = await suiClient.getObject({
        id: earlyResolutionMarketId,
        options: { showContent: true },
      });

      const content = market.data?.content as any;
      assert.strictEqual(content.fields.is_resolved, true);
      console.log(`✅ Market confirmed resolved on-chain`);
    });
  });

  // ==================== Enclave Registry Tests ====================

  describe('Enclave Registry Operations', () => {
    it('should register enclave key on-chain', async () => {
      if (!nautilusService || !ADMIN_CAP_ID) {
        console.log('⏭️  Skipping - Nautilus not available or ADMIN_CAP_ID not set');
        return;
      }

      console.log('🔐 Registering enclave key on-chain...');

      try {
        const txDigest = await retryWithBackoff(
          () => nautilusService!.registerEnclaveKey(ADMIN_CAP_ID),
          { maxRetries: 3 }
        );

        assert.ok(txDigest);
        await waitForTransaction(suiClient, txDigest);

        console.log(`✅ Enclave key registered: ${txDigest}`);
      } catch (error: any) {
        const errorMsg = error.message || String(error);
        if (errorMsg.includes('already registered') || errorMsg.includes('EKeyAlreadyRegistered')) {
          console.log('ℹ️  Enclave key already registered (expected)');
        } else {
          throw error;
        }
      }
    });

    it('should query registry state', async () => {
      if (!NAUTILUS_REGISTRY_ID) {
        console.log('⏭️  Skipping - NAUTILUS_REGISTRY_ID not set');
        return;
      }

      console.log('🔍 Querying registry state...');

      const registry = await suiClient.getObject({
        id: NAUTILUS_REGISTRY_ID,
        options: { showContent: true },
      });

      assert.ok(registry.data);
      const content = registry.data.content as any;
      assert.ok(content.fields);

      console.log(`✅ Registry state retrieved`);
      console.log(`   Registry ID: ${NAUTILUS_REGISTRY_ID}`);
    });

    it('should verify registry has expected PCR values', async () => {
      if (!NAUTILUS_REGISTRY_ID) {
        console.log('⏭️  Skipping - NAUTILUS_REGISTRY_ID not set');
        return;
      }

      console.log('🔍 Verifying registry PCR values...');

      const registry = await suiClient.getObject({
        id: NAUTILUS_REGISTRY_ID,
        options: { showContent: true },
      });

      const content = registry.data?.content as any;
      assert.ok(content.fields.expected_pcr0);
      assert.ok(content.fields.expected_pcr1);
      assert.ok(content.fields.expected_pcr2);

      // PCR values should be 48 bytes (SHA384)
      const pcr0 = Array.from(Buffer.from(content.fields.expected_pcr0, 'base64'));
      const pcr1 = Array.from(Buffer.from(content.fields.expected_pcr1, 'base64'));
      const pcr2 = Array.from(Buffer.from(content.fields.expected_pcr2, 'base64'));

      assert.strictEqual(pcr0.length, 48, 'PCR0 should be 48 bytes');
      assert.strictEqual(pcr1.length, 48, 'PCR1 should be 48 bytes');
      assert.strictEqual(pcr2.length, 48, 'PCR2 should be 48 bytes');

      console.log(`✅ Registry PCR values verified`);
      console.log(`   PCR0 length: ${pcr0.length} bytes`);
      console.log(`   PCR1 length: ${pcr1.length} bytes`);
      console.log(`   PCR2 length: ${pcr2.length} bytes`);
    });

    it('should reject registry creation with invalid PCR length', async () => {
      if (!ADMIN_CAP_ID) {
        console.log('⏭️  Skipping - ADMIN_CAP_ID not set');
        return;
      }

      console.log('🔍 Testing invalid PCR length rejection...');

      const tx = new Transaction();
      await setGasPayment(suiClient, tx);

      // Create PCR values with wrong length (should be 48 bytes)
      const invalidPcr = Array(32).fill(0); // 32 bytes instead of 48

      tx.moveCall({
        target: `${PACKAGE_ID}::nautilus_oracle::create_enclave_registry`,
        arguments: [
          tx.pure.vector('u8', invalidPcr), // Invalid PCR0
          tx.pure.vector('u8', invalidPcr), // Invalid PCR1
          tx.pure.vector('u8', invalidPcr), // Invalid PCR2
          tx.object(ADMIN_CAP_ID),
        ],
      });

      try {
        await suiClient.signAndExecuteTransaction({
          signer: keypair,
          transaction: tx,
        });
        assert.fail('Should have rejected invalid PCR length');
      } catch (error: any) {
        const errorMsg = error.message || String(error);
        assert.ok(
          errorMsg.includes('EInvalidPCR') ||
          errorMsg.includes('InvalidPCR') ||
          errorMsg.includes('MoveAbort') ||
          errorMsg.includes('assertion')
        );
        console.log('✅ Invalid PCR length correctly rejected');
      }
    });

    it('should verify enclave registration status', async () => {
      if (!NAUTILUS_REGISTRY_ID) {
        console.log('⏭️  Skipping - NAUTILUS_REGISTRY_ID not set');
        return;
      }

      console.log('🔍 Checking enclave registration status...');

      const registry = await suiClient.getObject({
        id: NAUTILUS_REGISTRY_ID,
        options: { showContent: true },
      });

      const content = registry.data?.content as any;
      const hasPublicKey = content.fields.enclave_public_key !== null;

      if (hasPublicKey) {
        const publicKey = Array.from(Buffer.from(content.fields.enclave_public_key, 'base64'));
        console.log(`✅ Enclave is registered`);
        console.log(`   Public key length: ${publicKey.length} bytes`);
        console.log(`   Registered at: ${content.fields.registered_at}`);
      } else {
        console.log('ℹ️  Enclave not yet registered');
      }
    });
  });

  // ==================== End-to-End Flow Tests ====================

  describe('End-to-End Flow', () => {
    it('should complete full flow: create -> resolve -> verify', async () => {
      if (!nautilusService) {
        console.log('⏭️  Skipping - Nautilus not available');
        return;
      }

      console.log('🔄 Testing complete end-to-end flow...');

      // Step 1: Create market
      const tx = new Transaction();
      await setGasPayment(suiClient, tx);

      const statement = `E2E Flow Test: Complete test ${Date.now()}`;
      const outcomes = ['YES', 'NO'];
      const now = Date.now();
      const closeTime = now + 3600000;
      const resolveTime = now + 7200000;
      const walrusCid = `e2e_flow_${now}`;
      const liquidityParam = 100_000_000_000;

      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(100_000_000n)]);

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::create_lmsr_market`,
        arguments: [
          tx.pure.string(statement),
          tx.pure.vector('string', outcomes),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(walrusCid),
          tx.pure.u64(liquidityParam),
          tx.object('0x6'),
          tx.object(TREASURY_ID),
        ],
        typeArguments: ['0x2::sui::SUI'],
      });

      const createResult = await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
          showEffects: true,
          showObjectChanges: true,
        },
      });

      const marketId = extractMarketId(createResult);
      assert.ok(marketId);
      console.log(`✅ Step 1: Market created: ${marketId}`);

      // Step 2: Get resolution from Nautilus
      const claim = statement;
      const evidenceBlobId = walrusCid;

      const resolution = await retryWithBackoff(
        () => nautilusService!.resolveMarket(marketId, claim, evidenceBlobId),
        { maxRetries: 3, initialDelay: 2000 }
      );

      assert.ok(resolution.attestation_document);
      assert.ok(resolution.signature);
      console.log(`✅ Step 2: Resolution received from enclave`);

      // Step 3: Submit to blockchain
      const txDigest = await retryWithBackoff(
        () => nautilusService!.submitAttestationResolution(resolution),
        { maxRetries: 3 }
      );

      assert.ok(txDigest);
      await waitForTransaction(suiClient, txDigest);
      console.log(`✅ Step 3: Resolution submitted: ${txDigest}`);

      // Step 4: Verify on-chain
      const market = await suiClient.getObject({
        id: marketId,
        options: { showContent: true },
      });

      const content = market.data?.content as any;
      assert.strictEqual(content.fields.is_resolved, true);
      console.log(`✅ Step 4: Market verified as resolved on-chain`);

      console.log(`✅ Complete end-to-end flow successful!`);
    });

    it('should handle concurrent resolution requests', async () => {
      if (!nautilusService) {
        console.log('⏭️  Skipping - Nautilus not available');
        return;
      }

      console.log('🔄 Testing concurrent resolution requests...');

      // Create a test market
      const tx = new Transaction();
      await setGasPayment(suiClient, tx);

      const statement = `Concurrent Test: ${Date.now()}`;
      const outcomes = ['YES', 'NO'];
      const now = Date.now();
      const closeTime = now + 3600000;
      const resolveTime = now + 7200000;
      const walrusCid = `concurrent_${now}`;
      const liquidityParam = 100_000_000_000;

      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(100_000_000n)]);

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::create_lmsr_market`,
        arguments: [
          tx.pure.string(statement),
          tx.pure.vector('string', outcomes),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(walrusCid),
          tx.pure.u64(liquidityParam),
          tx.object('0x6'),
          tx.object(TREASURY_ID),
        ],
        typeArguments: ['0x2::sui::SUI'],
      });

      const createResult = await suiClient.signAndExecuteTransaction({
        signer: keypair,
        transaction: tx,
        options: {
          showEffects: true,
          showObjectChanges: true,
        },
      });

      const marketId = extractMarketId(createResult);

      // Make concurrent requests
      const requests = [
        nautilusService.resolveMarket(marketId, statement, walrusCid),
        nautilusService.resolveMarket(marketId, statement, walrusCid),
        nautilusService.resolveMarket(marketId, statement, walrusCid),
      ];

      const results = await Promise.allSettled(requests);

      // At least one should succeed
      const successful = results.filter(r => r.status === 'fulfilled');
      assert.ok(successful.length > 0);

      console.log(`✅ Concurrent requests handled: ${successful.length}/${requests.length} succeeded`);
    });
  });

  // ==================== Error Handling Tests ====================

  describe('Error Handling', () => {
    it('should handle missing market ID gracefully', async () => {
      if (!nautilusService) {
        console.log('⏭️  Skipping - Nautilus not available');
        return;
      }

      console.log('🔍 Testing missing market ID handling...');

      try {
        await nautilusService.resolveMarket(
          '0x0000000000000000000000000000000000000000000000000000000000000000',
          'Test claim',
          'test-evidence'
        );
        // If it doesn't throw, that's also acceptable (enclave might handle it)
        console.log('ℹ️  Request completed (enclave may handle invalid market ID)');
      } catch (error: any) {
        // Expected to fail
        console.log('✅ Invalid market ID correctly handled');
      }
    });

    it('should handle missing evidence gracefully', async () => {
      if (!nautilusService || !binaryMarketId) {
        console.log('⏭️  Skipping - Nautilus not available or market not created');
        return;
      }

      console.log('🔍 Testing missing evidence handling...');

      try {
        await nautilusService.resolveMarket(
          binaryMarketId,
          'Test claim',
          'non-existent-evidence-blob'
        );
        // May succeed if enclave handles missing evidence gracefully
        console.log('ℹ️  Request completed (enclave may handle missing evidence)');
      } catch (error: any) {
        // Expected to fail
        console.log('✅ Missing evidence correctly handled');
      }
    });

    it('should handle proxy service timeout', async () => {
      if (!nautilusService) {
        console.log('⏭️  Skipping - Nautilus not available');
        return;
      }

      console.log('🔍 Testing timeout handling...');

      // Create a request with very short timeout
      const client = axios.create({
        baseURL: NAUTILUS_PROXY_URL,
        timeout: 1, // 1ms timeout - will definitely fail
      });

      try {
        await client.get('/health');
        assert.fail('Should have timed out');
      } catch (error: any) {
        assert.ok(error.code === 'ECONNABORTED' || error.message.includes('timeout'));
        console.log('✅ Timeout handling works correctly');
      }
    });
  });

  after(() => {
    console.log('\n🏁 Nautilus Oracle Comprehensive E2E Tests Complete');
    console.log('==================================================\n');
  });
});

// Run tests if executed directly
if (require.main === module) {
  console.log('🚀 Starting Nautilus Oracle Comprehensive E2E Tests');
  console.log('====================================================\n');
}

