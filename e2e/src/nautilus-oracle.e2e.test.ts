/**
 * End-to-End Integration Test for Nautilus Oracle
 * Tests the complete flow from market creation to attestation-verified resolution
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { SuiClient } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import axios from 'axios';

// Test configuration
const SUI_RPC_URL = process.env.SUI_RPC_URL || 'https://fullnode.testnet.sui.io:443';
const PACKAGE_ID = process.env.PACKAGE_ID!;
const NAUTILUS_PROXY_URL = process.env.NAUTILUS_PROXY_URL || 'http://localhost:8080';
const NAUTILUS_ORACLE_CAP_ID = process.env.NAUTILUS_ORACLE_CAP_ID!;
const NAUTILUS_REGISTRY_ID = process.env.NAUTILUS_REGISTRY_ID!;

describe('Nautilus Oracle E2E Tests', () => {
  let suiClient: SuiClient;
  let keypair: Ed25519Keypair;
  let marketId: string;

  before(async () => {
    // Initialize Sui client
    suiClient = new SuiClient({ url: SUI_RPC_URL });

    // Load keypair
    const privateKey = process.env.ORACLE_PRIVATE_KEY || process.env.PRIVATE_KEY;
    if (!privateKey) {
      throw new Error('ORACLE_PRIVATE_KEY not set');
    }

    keypair = privateKey.startsWith('suiprivkey')
      ? Ed25519Keypair.fromSecretKey(privateKey)
      : Ed25519Keypair.fromSecretKey(Buffer.from(privateKey, 'hex'));

    console.log('🔧 Test setup complete');
    console.log(`   Sui RPC: ${SUI_RPC_URL}`);
    console.log(`   Nautilus Proxy: ${NAUTILUS_PROXY_URL}`);
    console.log(`   Address: ${keypair.toSuiAddress()}`);
  });

  it('should check Nautilus oracle health', async () => {
    console.log('🏥 Checking Nautilus oracle health...');

    const response = await axios.get(`${NAUTILUS_PROXY_URL}/health`);

    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.data.proxy, 'healthy');
    assert.ok(response.data.enclave);
    assert.ok(response.data.enclave.status);

    console.log(`✅ Health check passed: ${response.data.enclave.status}`);
    console.log(`   Checks: ${JSON.stringify(response.data.enclave.checks)}`);
  });

  it('should get attestation document from enclave', async () => {
    console.log('📜 Getting attestation document...');

    const response = await axios.get(`${NAUTILUS_PROXY_URL}/attestation`);

    assert.strictEqual(response.status, 200);
    assert.ok(response.data.attestation_document);
    assert.ok(response.data.public_key);
    assert.ok(response.data.timestamp);

    console.log(`✅ Attestation received`);
    console.log(`   Public key: ${response.data.public_key.substring(0, 32)}...`);
    console.log(`   Document size: ${response.data.attestation_document.length} bytes (base64)`);
  });

  it('should create a test market', async () => {
    console.log('📊 Creating test market...');

    const tx = new Transaction();

    // Create LMSR market
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::create_lmsr_market`,
      arguments: [
        tx.pure.string('Will it rain tomorrow?'),
        tx.pure.vector('string', ['YES', 'NO']),
        tx.pure.u64(Date.now() + 3600000), // Close in 1 hour
        tx.pure.u64(Date.now() + 7200000), // Resolve in 2 hours
        tx.pure.string('test-evidence-blob'),
        tx.pure.u64(100_000_000_000), // 100 SUI liquidity
        tx.object('0x6'), // Clock
        tx.object(process.env.PROTOCOL_TREASURY_ID!),
      ],
      typeArguments: ['0x2::sui::SUI'],
    });

    const result = await suiClient.signAndExecuteTransaction({
      transaction: tx,
      signer: keypair,
      options: {
        showEffects: true,
        showObjectChanges: true,
      },
    });

    assert.strictEqual(result.effects?.status?.status, 'success');

    // Extract market ID
    const createdObjects = result.objectChanges?.filter(
      (obj) => obj.type === 'created' && obj.objectType?.includes('LMSRMarket')
    );

    assert.ok(createdObjects && createdObjects.length > 0);
    marketId = (createdObjects[0] as any).objectId;

    console.log(`✅ Market created: ${marketId}`);
  });

  it('should resolve market with Nautilus attestation (mock evidence)', async () => {
    console.log('🔐 Resolving market with attestation verification...');

    // For testing, we'll use mock evidence
    // In production, this would be a real Walrus blob ID
    const mockEvidenceBlob = 'test-evidence-blob';
    const claim = 'Will it rain tomorrow?';

    try {
      // Call Nautilus proxy to get attestation-verified resolution
      const resolution = await axios.post(`${NAUTILUS_PROXY_URL}/resolve`, {
        market_id: marketId,
        claim,
        evidence_blob_id: mockEvidenceBlob,
      });

      assert.strictEqual(resolution.status, 200);
      assert.ok(typeof resolution.data.outcome === 'boolean');
      assert.ok(resolution.data.confidence >= 0 && resolution.data.confidence <= 1);
      assert.ok(resolution.data.attestation_document);
      assert.ok(resolution.data.signature);

      console.log(`✅ Resolution received from enclave`);
      console.log(`   Outcome: ${resolution.data.outcome ? 'YES' : 'NO'}`);
      console.log(`   Confidence: ${(resolution.data.confidence * 100).toFixed(1)}%`);
      console.log(`   Reasoning: ${resolution.data.reasoning.substring(0, 100)}...`);

      // Submit to blockchain with attestation
      const tx = new Transaction();

      const attestationBytes = Array.from(
        Buffer.from(resolution.data.attestation_document, 'base64')
      );
      const signatureBytes = Array.from(Buffer.from(resolution.data.signature, 'base64'));

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::resolve_binary_market_with_attestation`,
        arguments: [
          tx.object(marketId),
          tx.object('0x6'), // Clock
          tx.pure.bool(resolution.data.outcome),
          tx.pure.vector('u8', attestationBytes),
          tx.pure.vector('u8', signatureBytes),
          tx.object(NAUTILUS_ORACLE_CAP_ID),
          tx.object(NAUTILUS_REGISTRY_ID),
        ],
      });

      const txResult = await suiClient.signAndExecuteTransaction({
        transaction: tx,
        signer: keypair,
        options: {
          showEffects: true,
        },
      });

      assert.strictEqual(txResult.effects?.status?.status, 'success');

      console.log(`✅ Attestation-verified resolution submitted on-chain`);
      console.log(`   Transaction: ${txResult.digest}`);
    } catch (error: any) {
      // If Nautilus is not running, skip this test
      if (error.code === 'ECONNREFUSED') {
        console.log('⚠️  Nautilus oracle not running, skipping test');
        return;
      }
      throw error;
    }
  });

  it('should verify market is resolved', async () => {
    console.log('🔍 Verifying market resolution...');

    const marketObject = await suiClient.getObject({
      id: marketId,
      options: { showContent: true },
    });

    assert.ok(marketObject.data);
    const content = marketObject.data.content as any;
    assert.strictEqual(content.fields.is_resolved, true);

    console.log(`✅ Market confirmed resolved on-chain`);
    console.log(`   Winning outcome: ${content.fields.winning_outcome}`);
  });

  it('should check enclave status', async () => {
    console.log('📊 Checking enclave status...');

    try {
      const response = await axios.get(`${NAUTILUS_PROXY_URL}/enclave/status`);

      assert.strictEqual(response.status, 200);
      assert.ok(Array.isArray(response.data));

      if (response.data.length > 0) {
        const enclave = response.data[0];
        assert.ok(enclave.EnclaveID);
        assert.strictEqual(enclave.State, 'RUNNING');
        assert.ok(enclave.MemoryMiB);
        assert.ok(enclave.NumberOfCPUs);

        console.log(`✅ Enclave running: ${enclave.EnclaveID}`);
        console.log(`   Memory: ${enclave.MemoryMiB}MB`);
        console.log(`   CPUs: ${enclave.NumberOfCPUs}`);
        console.log(`   CID: ${enclave.EnclaveCID}`);
      }
    } catch (error: any) {
      if (error.code === 'ECONNREFUSED') {
        console.log('⚠️  Nautilus proxy not running, skipping test');
        return;
      }
      throw error;
    }
  });

  after(() => {
    console.log('🏁 Nautilus oracle E2E tests complete');
  });
});

// Run tests
if (require.main === module) {
  console.log('🚀 Starting Nautilus Oracle E2E Tests');
  console.log('=====================================\n');
}
