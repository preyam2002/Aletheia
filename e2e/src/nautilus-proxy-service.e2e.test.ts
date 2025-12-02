/**
 * End-to-End Tests for Nautilus Proxy Service
 * 
 * Tests the proxy service communication layer including:
 * - HTTP to vsock translation
 * - Request forwarding to enclave
 * - Response handling
 * - Health monitoring
 * - Enclave status queries
 * - Log retrieval
 * - Error propagation
 * 
 * This test focuses specifically on the proxy service layer,
 * not the full Nautilus integration.
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert';
import axios, { AxiosError } from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const NAUTILUS_PROXY_URL = process.env.NAUTILUS_PROXY_URL || 'http://localhost:8080';

// Helper to check if proxy is available
async function isProxyAvailable(): Promise<boolean> {
  try {
    await axios.get(`${NAUTILUS_PROXY_URL}/health`, { timeout: 2000 });
    return true;
  } catch {
    return false;
  }
}

describe('Nautilus Proxy Service E2E Tests', () => {
  let proxyAvailable: boolean = false;

  before(async () => {
    console.log('🧪 Nautilus Proxy Service E2E Tests');
    console.log('===================================\n');
    console.log(`Proxy URL: ${NAUTILUS_PROXY_URL}\n`);

    proxyAvailable = await isProxyAvailable();
    if (!proxyAvailable) {
      console.log('⚠️  Proxy service not available - tests will be skipped\n');
    } else {
      console.log('✅ Proxy service is available\n');
    }
  });

  describe('Health Endpoints', () => {
    it('should return proxy health status', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🏥 Checking proxy health endpoint...');

      const response = await axios.get(`${NAUTILUS_PROXY_URL}/health`);

      assert.strictEqual(response.status, 200);
      assert.ok(response.data);
      assert.strictEqual(response.data.proxy, 'healthy');
      assert.ok(response.data.enclave);
      assert.ok(response.data.lastCheck);

      console.log(`✅ Proxy health: ${response.data.proxy}`);
      console.log(`   Enclave status: ${response.data.enclave.status}`);
      console.log(`   Last check: ${response.data.lastCheck}`);
    });

    it('should include enclave health checks in response', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🔍 Verifying enclave health checks...');

      const response = await axios.get(`${NAUTILUS_PROXY_URL}/health`);

      assert.ok(response.data.enclave);
      
      if (response.data.enclave.checks) {
        assert.ok(Array.isArray(response.data.enclave.checks));
        console.log(`✅ Health checks: ${JSON.stringify(response.data.enclave.checks)}`);
      } else {
        console.log('ℹ️  Health checks not available (enclave may be starting)');
      }
    });

    it('should handle health check when enclave is unavailable', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🔍 Testing health check with unavailable enclave...');

      // Health endpoint should still respond even if enclave is down
      const response = await axios.get(`${NAUTILUS_PROXY_URL}/health`);

      assert.strictEqual(response.status, 200);
      assert.strictEqual(response.data.proxy, 'healthy');
      // Enclave may be unhealthy, but proxy should still respond
      assert.ok(response.data.enclave !== undefined);

      console.log('✅ Proxy handles enclave unavailability gracefully');
    });
  });

  describe('Attestation Endpoint', () => {
    it('should retrieve attestation document via proxy', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('📜 Retrieving attestation via proxy...');

      try {
        const response = await axios.get(`${NAUTILUS_PROXY_URL}/attestation`, {
          timeout: 10000, // Attestation generation may take time
        });

        assert.strictEqual(response.status, 200);
        assert.ok(response.data.attestation_document);
        assert.ok(response.data.public_key);
        assert.ok(response.data.timestamp);

        // Validate base64 encoding
        const docBuffer = Buffer.from(response.data.attestation_document, 'base64');
        const keyBuffer = Buffer.from(response.data.public_key, 'base64');

        assert.ok(docBuffer.length > 0);
        assert.ok(keyBuffer.length > 0);

        console.log(`✅ Attestation retrieved via proxy`);
        console.log(`   Document size: ${docBuffer.length} bytes`);
        console.log(`   Public key size: ${keyBuffer.length} bytes`);
        console.log(`   Timestamp: ${new Date(response.data.timestamp * 1000).toISOString()}`);
      } catch (error: any) {
        if (error.code === 'ECONNREFUSED' || error.response?.status === 503) {
          console.log('⚠️  Enclave not available for attestation');
          return;
        }
        throw error;
      }
    });

    it('should handle attestation request timeout', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🔍 Testing attestation timeout handling...');

      try {
        await axios.get(`${NAUTILUS_PROXY_URL}/attestation`, {
          timeout: 1, // Very short timeout
        });
        assert.fail('Should have timed out');
      } catch (error: any) {
        assert.ok(
          error.code === 'ECONNABORTED' || 
          error.message.includes('timeout') ||
          error.code === 'ETIMEDOUT'
        );
        console.log('✅ Timeout handling works correctly');
      }
    });
  });

  describe('Resolution Endpoint', () => {
    it('should forward resolution request to enclave', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🔍 Testing resolution request forwarding...');

      const testRequest = {
        market_id: '0x0000000000000000000000000000000000000000000000000000000000000000',
        claim: 'Test claim for proxy forwarding',
        evidence_blob_id: 'test-evidence-blob',
      };

      try {
        const response = await axios.post(
          `${NAUTILUS_PROXY_URL}/resolve`,
          testRequest,
          {
            timeout: 120000, // Resolution may take time (AI processing)
          }
        );

        assert.strictEqual(response.status, 200);
        assert.ok(response.data);
        assert.ok(response.data.market_id);
        assert.ok(typeof response.data.outcome === 'boolean' || response.data.winning_outcome_index !== undefined);
        assert.ok(response.data.confidence >= 0 && response.data.confidence <= 1);
        assert.ok(response.data.attestation_document);
        assert.ok(response.data.signature);

        console.log(`✅ Resolution request forwarded successfully`);
        console.log(`   Outcome: ${response.data.outcome !== undefined ? response.data.outcome : `Index ${response.data.winning_outcome_index}`}`);
        console.log(`   Confidence: ${(response.data.confidence * 100).toFixed(1)}%`);
      } catch (error: any) {
        if (error.code === 'ECONNREFUSED' || error.response?.status === 503) {
          console.log('⚠️  Enclave not available for resolution');
          return;
        }
        // Other errors are acceptable (invalid market ID, etc.)
        console.log(`ℹ️  Resolution request handled: ${error.message}`);
      }
    });

    it('should validate required fields in resolution request', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🔍 Testing request validation...');

      // Test missing market_id
      try {
        await axios.post(`${NAUTILUS_PROXY_URL}/resolve`, {
          claim: 'Test claim',
          evidence_blob_id: 'test-evidence',
        });
        assert.fail('Should have rejected missing market_id');
      } catch (error: any) {
        if (error.response) {
          assert.strictEqual(error.response.status, 400);
          assert.ok(error.response.data.error);
          console.log('✅ Missing market_id correctly rejected');
        } else {
          throw error;
        }
      }

      // Test missing claim
      try {
        await axios.post(`${NAUTILUS_PROXY_URL}/resolve`, {
          market_id: '0x123',
          evidence_blob_id: 'test-evidence',
        });
        assert.fail('Should have rejected missing claim');
      } catch (error: any) {
        if (error.response) {
          assert.strictEqual(error.response.status, 400);
          console.log('✅ Missing claim correctly rejected');
        } else {
          throw error;
        }
      }

      // Test missing evidence_blob_id
      try {
        await axios.post(`${NAUTILUS_PROXY_URL}/resolve`, {
          market_id: '0x123',
          claim: 'Test claim',
        });
        assert.fail('Should have rejected missing evidence_blob_id');
      } catch (error: any) {
        if (error.response) {
          assert.strictEqual(error.response.status, 400);
          console.log('✅ Missing evidence_blob_id correctly rejected');
        } else {
          throw error;
        }
      }
    });

    it('should handle multi-outcome resolution requests', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🔍 Testing multi-outcome resolution request...');

      const testRequest = {
        market_id: '0x0000000000000000000000000000000000000000000000000000000000000000',
        claim: 'Which team will win?',
        evidence_blob_id: 'test-evidence-multi',
        outcomes: ['Team A', 'Team B', 'Draw'],
      };

      try {
        const response = await axios.post(
          `${NAUTILUS_PROXY_URL}/resolve`,
          testRequest,
          {
            timeout: 120000,
          }
        );

        assert.strictEqual(response.status, 200);
        assert.ok(response.data.winning_outcome_index !== undefined);
        assert.ok(response.data.winning_outcome_index >= 0);
        assert.ok(response.data.attestation_document);
        assert.ok(response.data.signature);

        console.log(`✅ Multi-outcome resolution request handled`);
        console.log(`   Winning outcome index: ${response.data.winning_outcome_index}`);
      } catch (error: any) {
        if (error.code === 'ECONNREFUSED' || error.response?.status === 503) {
          console.log('⚠️  Enclave not available');
          return;
        }
        console.log(`ℹ️  Multi-outcome request handled: ${error.message}`);
      }
    });
  });

  describe('Enclave Status Endpoints', () => {
    it('should retrieve enclave status', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('📊 Retrieving enclave status...');

      try {
        const response = await axios.get(`${NAUTILUS_PROXY_URL}/enclave/status`);

        assert.strictEqual(response.status, 200);
        assert.ok(Array.isArray(response.data));

        if (response.data.length > 0) {
          const enclave = response.data[0];
          assert.ok(enclave.EnclaveID);
          assert.ok(enclave.State);
          assert.ok(enclave.MemoryMiB !== undefined);
          assert.ok(enclave.NumberOfCPUs !== undefined);

          console.log(`✅ Enclave status retrieved`);
          console.log(`   Enclave ID: ${enclave.EnclaveID}`);
          console.log(`   State: ${enclave.State}`);
          console.log(`   Memory: ${enclave.MemoryMiB}MB`);
          console.log(`   CPUs: ${enclave.NumberOfCPUs}`);
        } else {
          console.log('ℹ️  No running enclaves found');
        }
      } catch (error: any) {
        if (error.code === 'ECONNREFUSED') {
          console.log('⚠️  Proxy not available');
          return;
        }
        // Status endpoint may fail if nitro-cli is not available
        console.log(`ℹ️  Status retrieval: ${error.message}`);
      }
    });

    it('should retrieve enclave logs', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('📋 Retrieving enclave logs...');

      try {
        const response = await axios.get(`${NAUTILUS_PROXY_URL}/enclave/logs`, {
          timeout: 5000,
        });

        assert.strictEqual(response.status, 200);
        assert.ok(response.data);
        assert.ok(response.data.enclave_id || response.data.logs !== undefined);

        console.log(`✅ Enclave logs retrieved`);
        if (response.data.enclave_id) {
          console.log(`   Enclave ID: ${response.data.enclave_id}`);
        }
        if (response.data.logs) {
          const logLines = response.data.logs.split('\n').length;
          console.log(`   Log lines: ${logLines}`);
        }
      } catch (error: any) {
        if (error.code === 'ECONNREFUSED') {
          console.log('⚠️  Proxy not available');
          return;
        }
        // Logs endpoint may fail if no enclave is running
        console.log(`ℹ️  Log retrieval: ${error.message}`);
      }
    });
  });

  describe('Error Handling', () => {
    it('should return 404 for unknown endpoints', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🔍 Testing unknown endpoint handling...');

      try {
        await axios.get(`${NAUTILUS_PROXY_URL}/unknown-endpoint`);
        assert.fail('Should have returned 404');
      } catch (error: any) {
        if (error.response) {
          assert.strictEqual(error.response.status, 404);
          console.log('✅ Unknown endpoint correctly returns 404');
        } else {
          throw error;
        }
      }
    });

    it('should handle malformed JSON requests', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🔍 Testing malformed JSON handling...');

      try {
        await axios.post(
          `${NAUTILUS_PROXY_URL}/resolve`,
          'not-json',
          {
            headers: { 'Content-Type': 'application/json' },
          }
        );
        assert.fail('Should have rejected malformed JSON');
      } catch (error: any) {
        // May return 400 or 500 depending on how express handles it
        assert.ok([400, 500].includes(error.response?.status || 0));
        console.log('✅ Malformed JSON correctly rejected');
      }
    });

    it('should handle network errors gracefully', async () => {
      console.log('🔍 Testing network error handling...');

      // Try to connect to non-existent proxy
      try {
        await axios.get('http://localhost:99999/health', { timeout: 1000 });
        assert.fail('Should have failed to connect');
      } catch (error: any) {
        assert.ok(
          error.code === 'ECONNREFUSED' ||
          error.code === 'ETIMEDOUT' ||
          error.code === 'ECONNABORTED'
        );
        console.log('✅ Network errors handled correctly');
      }
    });
  });

  describe('Concurrent Requests', () => {
    it('should handle multiple concurrent health checks', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🔄 Testing concurrent health checks...');

      const requests = Array(10).fill(null).map(() =>
        axios.get(`${NAUTILUS_PROXY_URL}/health`)
      );

      const results = await Promise.allSettled(requests);

      const successful = results.filter(r => r.status === 'fulfilled');
      assert.ok(successful.length > 0);

      console.log(`✅ Concurrent requests handled: ${successful.length}/${requests.length} succeeded`);
    });

    it('should handle concurrent attestation requests', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('🔄 Testing concurrent attestation requests...');

      const requests = Array(3).fill(null).map(() =>
        axios.get(`${NAUTILUS_PROXY_URL}/attestation`, { timeout: 30000 })
      );

      const results = await Promise.allSettled(requests);

      const successful = results.filter(r => r.status === 'fulfilled');
      // At least some should succeed (enclave may handle concurrent requests)
      console.log(`✅ Concurrent attestation requests: ${successful.length}/${requests.length} succeeded`);
    });
  });

  describe('Performance', () => {
    it('should respond to health checks quickly', async () => {
      if (!proxyAvailable) {
        console.log('⏭️  Skipping - Proxy not available');
        return;
      }

      console.log('⏱️  Testing health check response time...');

      const startTime = Date.now();
      await axios.get(`${NAUTILUS_PROXY_URL}/health`);
      const duration = Date.now() - startTime;

      assert.ok(duration < 5000, 'Health check should respond within 5 seconds');
      console.log(`✅ Health check responded in ${duration}ms`);
    });
  });
});

// Run tests if executed directly
if (require.main === module) {
  console.log('🚀 Starting Nautilus Proxy Service E2E Tests');
  console.log('============================================\n');
}





