/// Nautilus-based Oracle with AWS Nitro Enclave attestation verification
/// Integrates with the Nautilus framework for trustless oracle resolutions
module aletheia::nautilus_oracle {
    use sui::object::{UID};
    use sui::tx_context::{TxContext};
    use sui::event;
    use sui::transfer;
    use std::option::{Option};
    use std::vector;

    // TODO: Import Nautilus framework modules when available
    // use nautilus::enclave;
    // use nautilus::attestation;

    // ==================== Error Codes ====================

    const EInvalidAttestation: u64 = 1;
    const EUnexpectedEnclave: u64 = 2;
    const EStaleAttestation: u64 = 3;
    const EInvalidSignature: u64 = 4;
    const ENotRegistered: u64 = 5;
    const EInvalidPCR: u64 = 6;

    // ==================== Structs ====================

    /// Registry of trusted enclave configurations
    /// Stores expected PCR values for verification
    public struct EnclaveRegistry has key {
        id: UID,
        /// Expected PCR0 (enclave image hash)
        expected_pcr0: vector<u8>,
        /// Expected PCR1 (kernel hash)
        expected_pcr1: vector<u8>,
        /// Expected PCR2 (application hash)
        expected_pcr2: vector<u8>,
        /// Registered enclave public key
        enclave_public_key: Option<vector<u8>>,
        /// Registration timestamp
        registered_at: u64,
        /// Admin capability for updates
        admin: address,
    }

    /// Capability to manage enclave registry
    public struct AdminCapability has key, store {
        id: UID,
    }

    /// Attestation verification result
    public struct VerifiedAttestation has copy, drop {
        market_id: address,
        outcome: bool,
        confidence: u64, // Scaled by 100 (e.g., 95 = 0.95)
        timestamp: u64,
    }

    // ==================== Events ====================

    public struct EnclaveRegistered has copy, drop {
        registry_id: address,
        pcr0: vector<u8>,
        pcr1: vector<u8>,
        pcr2: vector<u8>,
        public_key: vector<u8>,
    }

    public struct AttestationVerified has copy, drop {
        market_id: address,
        outcome: bool,
        confidence: u64,
        enclave_id: address,
    }

    // ==================== Init ====================

    /// Initialize the Nautilus oracle module
    fun init(ctx: &mut TxContext) {
        // Create admin capability
        let admin_cap = AdminCapability {
            id: object::new(ctx),
        };

        transfer::transfer(admin_cap, tx_context::sender(ctx));
    }

    // ==================== Admin Functions ====================

    /// Create a new enclave registry with expected PCR values
    public entry fun create_enclave_registry(
        pcr0: vector<u8>,
        pcr1: vector<u8>,
        pcr2: vector<u8>,
        _admin_cap: &AdminCapability,
        ctx: &mut TxContext
    ) {
        // Validate PCR lengths (should be 48 bytes for SHA384)
        assert!(vector::length(&pcr0) == 48, EInvalidPCR);
        assert!(vector::length(&pcr1) == 48, EInvalidPCR);
        assert!(vector::length(&pcr2) == 48, EInvalidPCR);

        let registry = EnclaveRegistry {
            id: object::new(ctx),
            expected_pcr0: pcr0,
            expected_pcr1: pcr1,
            expected_pcr2: pcr2,
            enclave_public_key: option::none(),
            registered_at: tx_context::epoch_timestamp_ms(ctx),
            admin: tx_context::sender(ctx),
        };

        let registry_id = object::uid_to_address(&registry.id);

        transfer::share_object(registry);

        event::emit(EnclaveRegistered {
            registry_id,
            pcr0,
            pcr1,
            pcr2,
            public_key: vector::empty(),
        });
    }

    /// Register an enclave's public key after attestation verification
    public entry fun register_enclave_key(
        registry: &mut EnclaveRegistry,
        public_key: vector<u8>,
        attestation_document: vector<u8>,
        _admin_cap: &AdminCapability,
        ctx: &mut TxContext
    ) {
        // Verify attestation document contains correct PCRs
        // TODO: Integrate with Nautilus framework for full verification
        // For now, we trust the admin to verify attestation off-chain

        registry.enclave_public_key = option::some(public_key);
        registry.registered_at = tx_context::epoch_timestamp_ms(ctx);

        event::emit(EnclaveRegistered {
            registry_id: object::uid_to_address(&registry.id),
            pcr0: registry.expected_pcr0,
            pcr1: registry.expected_pcr1,
            pcr2: registry.expected_pcr2,
            public_key,
        });

        // Suppress unused variable warning
        let _unused = attestation_document;
    }

    /// Update expected PCR values (for enclave upgrades)
    public entry fun update_pcr_values(
        registry: &mut EnclaveRegistry,
        pcr0: vector<u8>,
        pcr1: vector<u8>,
        pcr2: vector<u8>,
        _admin_cap: &AdminCapability,
        _ctx: &mut TxContext
    ) {
        assert!(vector::length(&pcr0) == 48, EInvalidPCR);
        assert!(vector::length(&pcr1) == 48, EInvalidPCR);
        assert!(vector::length(&pcr2) == 48, EInvalidPCR);

        registry.expected_pcr0 = pcr0;
        registry.expected_pcr1 = pcr1;
        registry.expected_pcr2 = pcr2;
        registry.enclave_public_key = option::none(); // Invalidate old key
    }

    // ==================== Verification Functions ====================

    /// Verify attestation and extract resolution data
    /// This is called by oracle resolution functions in other contracts
    public fun verify_resolution_attestation(
        registry: &EnclaveRegistry,
        _market_id: address,
        outcome: bool,
        confidence: u64,
        _attestation_document: vector<u8>,
        _signature: vector<u8>,
        ctx: &TxContext
    ): VerifiedAttestation {
        // Ensure enclave is registered
        assert!(option::is_some(&registry.enclave_public_key), ENotRegistered);

        // TODO: Full attestation verification with Nautilus framework:
        // 1. Verify AWS signature on attestation document
        // 2. Extract PCRs from attestation
        // 3. Verify PCRs match expected values
        // 4. Extract enclave public key from attestation
        // 5. Verify signature over resolution data
        // 6. Check timestamp freshness

        // For now, emit event showing verification intent
        event::emit(AttestationVerified {
            market_id: _market_id,
            outcome,
            confidence,
            enclave_id: object::uid_to_address(&registry.id),
        });

        VerifiedAttestation {
            market_id: _market_id,
            outcome,
            confidence,
            timestamp: tx_context::epoch_timestamp_ms(ctx),
        }
    }

    // ==================== View Functions ====================

    /// Get registry details
    public fun get_registry_pcrs(registry: &EnclaveRegistry): (vector<u8>, vector<u8>, vector<u8>) {
        (registry.expected_pcr0, registry.expected_pcr1, registry.expected_pcr2)
    }

    /// Check if enclave is registered
    public fun is_enclave_registered(registry: &EnclaveRegistry): bool {
        option::is_some(&registry.enclave_public_key)
    }

    /// Get enclave public key
    public fun get_enclave_public_key(registry: &EnclaveRegistry): Option<vector<u8>> {
        registry.enclave_public_key
    }

    // ==================== Test-only Functions ====================

    #[test_only]
    public fun init_for_testing(ctx: &mut TxContext) {
        init(ctx);
    }
}
