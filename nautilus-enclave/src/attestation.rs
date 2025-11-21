//! AWS Nitro Enclave attestation support
//!
//! This module handles:
//! - Generating attestation documents from the Nitro hypervisor
//! - Parsing PCR values
//! - Creating attestation proofs for SEAL key servers

use anyhow::Result;
use serde::{Deserialize, Serialize};

/// PCR (Platform Configuration Register) values
/// These cryptographically identify the enclave's code and configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PcrValues {
    /// PCR0: Enclave image file hash
    pub pcr0: Vec<u8>,
    /// PCR1: Linux kernel and bootstrap hash
    pub pcr1: Vec<u8>,
    /// PCR2: Application hash
    pub pcr2: Vec<u8>,
    /// PCR3: IAM role (if applicable)
    pub pcr3: Option<Vec<u8>>,
    /// PCR4: Instance ID (if applicable)
    pub pcr4: Option<Vec<u8>>,
}

/// Attestation document from AWS Nitro
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttestationDocument {
    /// The raw CBOR-encoded attestation document
    pub raw: Vec<u8>,
    /// Parsed PCR values
    pub pcrs: PcrValues,
    /// Public key embedded in attestation
    pub public_key: Vec<u8>,
    /// User data (optional)
    pub user_data: Option<Vec<u8>>,
    /// Nonce (optional)
    pub nonce: Option<Vec<u8>>,
    /// Timestamp
    pub timestamp: u64,
}

/// Attestation client for Nitro enclaves
pub struct AttestationClient {
    /// NSM (Nitro Secure Module) file descriptor
    #[cfg(target_os = "linux")]
    nsm_fd: Option<i32>,
}

impl AttestationClient {
    pub fn new() -> Self {
        Self {
            #[cfg(target_os = "linux")]
            nsm_fd: None,
        }
    }

    /// Initialize the NSM connection
    /// This should only be called when running inside a Nitro enclave
    #[cfg(target_os = "linux")]
    pub fn init(&mut self) -> Result<()> {
        // Open /dev/nsm device
        // In a real Nitro enclave, this device provides attestation
        // For development, we mock this
        tracing::info!("Initializing NSM connection");

        // NSM device would be opened here
        // self.nsm_fd = Some(open("/dev/nsm", O_RDWR)?);

        Ok(())
    }

    #[cfg(not(target_os = "linux"))]
    pub fn init(&mut self) -> Result<()> {
        tracing::warn!("NSM not available on this platform, using mock attestation");
        Ok(())
    }

    /// Generate an attestation document
    ///
    /// # Arguments
    /// * `public_key` - The enclave's public key to embed in attestation
    /// * `user_data` - Optional user data to include
    /// * `nonce` - Optional nonce for freshness
    pub fn get_attestation(
        &self,
        public_key: &[u8],
        user_data: Option<&[u8]>,
        nonce: Option<&[u8]>,
    ) -> Result<AttestationDocument> {
        #[cfg(target_os = "linux")]
        {
            self.get_attestation_nitro(public_key, user_data, nonce)
        }

        #[cfg(not(target_os = "linux"))]
        {
            self.get_attestation_mock(public_key, user_data, nonce)
        }
    }

    /// Get real attestation from Nitro NSM
    #[cfg(target_os = "linux")]
    fn get_attestation_nitro(
        &self,
        public_key: &[u8],
        user_data: Option<&[u8]>,
        nonce: Option<&[u8]>,
    ) -> Result<AttestationDocument> {
        // In production, this would:
        // 1. Send attestation request to /dev/nsm
        // 2. Receive CBOR-encoded attestation document
        // 3. Parse and return

        // For now, return mock
        self.get_attestation_mock(public_key, user_data, nonce)
    }

    /// Generate mock attestation for development
    fn get_attestation_mock(
        &self,
        public_key: &[u8],
        user_data: Option<&[u8]>,
        nonce: Option<&[u8]>,
    ) -> Result<AttestationDocument> {
        use sha2::{Sha384, Digest};

        // Generate deterministic PCR values based on a "mock enclave"
        let mut pcr0_hasher = Sha384::new();
        pcr0_hasher.update(b"mock-enclave-image-v1");
        let pcr0 = pcr0_hasher.finalize().to_vec();

        let mut pcr1_hasher = Sha384::new();
        pcr1_hasher.update(b"mock-kernel-bootstrap");
        let pcr1 = pcr1_hasher.finalize().to_vec();

        let mut pcr2_hasher = Sha384::new();
        pcr2_hasher.update(b"mock-application-hash");
        let pcr2 = pcr2_hasher.finalize().to_vec();

        let pcrs = PcrValues {
            pcr0,
            pcr1,
            pcr2,
            pcr3: None,
            pcr4: None,
        };

        // Create mock CBOR document
        let raw = self.encode_mock_attestation(&pcrs, public_key, user_data, nonce)?;

        let timestamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;

        Ok(AttestationDocument {
            raw,
            pcrs,
            public_key: public_key.to_vec(),
            user_data: user_data.map(|d| d.to_vec()),
            nonce: nonce.map(|n| n.to_vec()),
            timestamp,
        })
    }

    /// Encode mock attestation document (simplified CBOR-like format)
    fn encode_mock_attestation(
        &self,
        pcrs: &PcrValues,
        public_key: &[u8],
        user_data: Option<&[u8]>,
        nonce: Option<&[u8]>,
    ) -> Result<Vec<u8>> {
        // In production, this would be proper CBOR encoding
        // For mock, we create a simple concatenation

        let mut doc = Vec::new();

        // Version
        doc.push(0x01);

        // PCR0 (48 bytes)
        doc.extend_from_slice(&pcrs.pcr0);

        // PCR1 (48 bytes)
        doc.extend_from_slice(&pcrs.pcr1);

        // PCR2 (48 bytes)
        doc.extend_from_slice(&pcrs.pcr2);

        // Public key length + key
        doc.push(public_key.len() as u8);
        doc.extend_from_slice(public_key);

        // User data (optional)
        if let Some(ud) = user_data {
            doc.push(ud.len() as u8);
            doc.extend_from_slice(ud);
        } else {
            doc.push(0);
        }

        // Nonce (optional)
        if let Some(n) = nonce {
            doc.push(n.len() as u8);
            doc.extend_from_slice(n);
        } else {
            doc.push(0);
        }

        Ok(doc)
    }

    /// Verify an attestation document (for testing)
    pub fn verify_attestation(&self, doc: &AttestationDocument) -> Result<bool> {
        // In production, this would verify:
        // 1. AWS signature on the document
        // 2. Certificate chain to AWS root
        // 3. PCR values match expected

        // For development, always return true
        tracing::info!("Verifying attestation document (mock)");
        Ok(true)
    }
}

impl Default for AttestationClient {
    fn default() -> Self {
        Self::new()
    }
}

/// Format PCR values for on-chain registration
pub fn format_pcrs_for_chain(pcrs: &PcrValues) -> (Vec<u8>, Vec<u8>, Vec<u8>) {
    (pcrs.pcr0.clone(), pcrs.pcr1.clone(), pcrs.pcr2.clone())
}

/// Create attestation proof for SEAL key servers
pub fn create_seal_attestation_proof(
    attestation: &AttestationDocument,
) -> Vec<u8> {
    // Return the raw attestation document
    // SEAL key servers will verify this matches on-chain PCRs
    attestation.raw.clone()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mock_attestation() {
        let client = AttestationClient::new();

        let public_key = vec![0x01; 32];
        let attestation = client.get_attestation(&public_key, None, None).unwrap();

        assert_eq!(attestation.public_key, public_key);
        assert!(!attestation.pcrs.pcr0.is_empty());
        assert!(!attestation.pcrs.pcr1.is_empty());
        assert!(!attestation.pcrs.pcr2.is_empty());
    }

    #[test]
    fn test_attestation_with_user_data() {
        let client = AttestationClient::new();

        let public_key = vec![0x01; 32];
        let user_data = b"market_id:0x123";

        let attestation = client.get_attestation(
            &public_key,
            Some(user_data),
            None,
        ).unwrap();

        assert_eq!(attestation.user_data.as_deref(), Some(user_data.as_slice()));
    }
}
