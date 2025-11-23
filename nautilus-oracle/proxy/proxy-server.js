#!/usr/bin/env node
/**
 * Parent EC2 Proxy Service for Nautilus Oracle
 *
 * This service runs on the parent EC2 instance and:
 * 1. Accepts HTTP requests from external clients
 * 2. Forwards requests to the enclave via vsock
 * 3. Returns enclave responses to clients
 * 4. Provides monitoring and health checks
 */

const express = require('express');
const { spawn } = require('child_process');
const axios = require('axios');

const app = express();
app.use(express.json());

// Configuration
const ENCLAVE_CID = process.env.ENCLAVE_CID || '16';
const ENCLAVE_PORT = process.env.ENCLAVE_PORT || '3000';
const PROXY_PORT = process.env.PROXY_PORT || '8080';
const ORACLE_BACKEND_URL = process.env.ORACLE_BACKEND_URL || 'http://localhost:4001';

// Health status
let enclaveHealthy = false;
let lastHealthCheck = null;

// Local TCP port for vsock bridge (via socat)
// Socat should be running as a separate systemd service
const VSOCK_BRIDGE_PORT = 3001;

/**
 * Forward request to enclave via vsock using socat bridge
 * Assumes socat is running as a systemd service on port 3001
 */
async function forwardToEnclave(path, method = 'GET', data = null) {
  try {
    const config = {
      method: method.toLowerCase(),
      url: `http://localhost:${VSOCK_BRIDGE_PORT}${path}`,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json'
      }
    };
    
    if (data) {
      config.data = data;
    }
    
    const response = await axios(config);
    return response.data;
  } catch (error) {
    if (error.code === 'ECONNREFUSED') {
      throw new Error(`Cannot connect to enclave bridge. Is socat service running? Check: sudo systemctl status nautilus-socat-bridge`);
    }
    throw new Error(`Enclave communication failed: ${error.message}`);
  }
}

/**
 * Check enclave health
 */
async function checkEnclaveHealth() {
  try {
    const result = await forwardToEnclave('/health_check', 'GET');
    enclaveHealthy = result.status === 'healthy';
    lastHealthCheck = new Date();
    return result;
  } catch (error) {
    enclaveHealthy = false;
    lastHealthCheck = new Date();
    throw error;
  }
}

// API Routes

/**
 * Proxy health check endpoint
 */
app.get('/health', async (req, res) => {
  try {
    const enclaveHealth = await checkEnclaveHealth();
    res.json({
      proxy: 'healthy',
      enclave: enclaveHealth,
      lastCheck: lastHealthCheck
    });
  } catch (error) {
    res.status(503).json({
      proxy: 'healthy',
      enclave: 'unhealthy',
      error: error.message,
      lastCheck: lastHealthCheck
    });
  }
});

/**
 * Get attestation document from enclave
 */
app.get('/attestation', async (req, res) => {
  try {
    console.log('📋 Fetching attestation document from enclave...');
    const attestation = await forwardToEnclave('/get_attestation', 'GET');
    res.json(attestation);
  } catch (error) {
    console.error('❌ Failed to get attestation:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Process resolution request
 * Receives request from backend, forwards to enclave, returns signed result
 */
app.post('/resolve', async (req, res) => {
  try {
    const { market_id, claim, evidence_blob_id } = req.body;

    if (!market_id || !claim || !evidence_blob_id) {
      return res.status(400).json({
        error: 'Missing required fields: market_id, claim, evidence_blob_id'
      });
    }

    console.log(`🔍 Processing resolution for market: ${market_id}`);

    // Forward to enclave
    const result = await forwardToEnclave('/process_data', 'POST', {
      market_id,
      claim,
      evidence_blob_id
    });

    console.log(`✅ Resolution complete: ${result.outcome}`);

    // Optionally submit to blockchain via backend
    if (process.env.AUTO_SUBMIT === 'true') {
      try {
        await axios.post(`${ORACLE_BACKEND_URL}/api/resolutions/submit`, {
          ...result,
          source: 'nautilus-oracle'
        });
        console.log('📤 Submitted to blockchain via backend');
      } catch (submitError) {
        console.error('⚠️  Failed to auto-submit:', submitError.message);
        // Don't fail the request - client can submit manually
      }
    }

    res.json(result);
  } catch (error) {
    console.error('❌ Resolution failed:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Get enclave status and measurements
 */
app.get('/enclave/status', async (req, res) => {
  try {
    const process = spawn('nitro-cli', ['describe-enclaves']);
    let stdout = '';

    process.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    process.on('close', (code) => {
      if (code === 0) {
        try {
          const enclaves = JSON.parse(stdout);
          res.json(enclaves);
        } catch (e) {
          res.status(500).json({ error: 'Failed to parse enclave status' });
        }
      } else {
        res.status(500).json({ error: 'Failed to get enclave status' });
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Get enclave console logs
 */
app.get('/enclave/logs', async (req, res) => {
  try {
    // Get enclave ID first
    const describeProcess = spawn('nitro-cli', ['describe-enclaves']);
    let enclaveId = '';

    describeProcess.stdout.on('data', (data) => {
      try {
        const enclaves = JSON.parse(data.toString());
        if (enclaves.length > 0) {
          enclaveId = enclaves[0].EnclaveID;
        }
      } catch (e) {}
    });

    describeProcess.on('close', () => {
      if (!enclaveId) {
        return res.status(404).json({ error: 'No running enclave found' });
      }

      const logsProcess = spawn('nitro-cli', ['console', '--enclave-id', enclaveId]);
      let logs = '';

      logsProcess.stdout.on('data', (data) => {
        logs += data.toString();
      });

      setTimeout(() => {
        logsProcess.kill();
        res.json({ enclave_id: enclaveId, logs });
      }, 2000); // Collect logs for 2 seconds
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Periodic health checks
setInterval(async () => {
  try {
    await checkEnclaveHealth();
    console.log(`✅ Enclave health check: ${enclaveHealthy ? 'healthy' : 'unhealthy'}`);
  } catch (error) {
    console.error('❌ Health check failed:', error.message);
  }
}, 60000); // Every minute

// Startup
app.listen(PROXY_PORT, () => {
  console.log('🚀 Nautilus Oracle Proxy Service');
  console.log(`   Listening on port ${PROXY_PORT}`);
  console.log(`   Enclave CID: ${ENCLAVE_CID}`);
  console.log(`   Enclave Port: ${ENCLAVE_PORT}`);
  console.log(`   VSOCK Bridge: localhost:${VSOCK_BRIDGE_PORT} (via socat service)`);
  console.log('');

  // Wait a moment for socat bridge to be ready, then do initial health check
  setTimeout(() => {
    checkEnclaveHealth()
      .then(() => console.log('✅ Initial health check passed'))
      .catch((err) => console.error('❌ Initial health check failed:', err.message));
  }, 1000);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down proxy service...');
  process.exit(0);
});
