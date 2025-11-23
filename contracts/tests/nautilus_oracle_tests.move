/// Tests for Nautilus Oracle system
#[test_only]
module aletheia::nautilus_oracle_tests;

use aletheia::nautilus_oracle::{Self, EnclaveRegistry, AdminCapability};
use sui::test_scenario::{Self as ts};

const ADMIN: address = @0xAD;

/// Helper function to create a 48-byte PCR vector
fun create_pcr(): vector<u8> {
    let mut pcr = vector::empty<u8>();
    let mut i = 0;
    while (i < 48) {
        vector::push_back(&mut pcr, 1u8);
        i = i + 1;
    };
    pcr
}

/// Test: Initialize Nautilus oracle module
#[test]
fun test_init() {
    let mut scenario = ts::begin(ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, ADMIN);
        nautilus_oracle::init_for_testing(ts::ctx(&mut scenario));
    };

    // Verify admin capability was created
    {
        ts::next_tx(&mut scenario, ADMIN);
        let _cap = ts::take_from_sender<AdminCapability>(&scenario);
        // If we can take it, it exists
    };

    ts::end(scenario);
}

/// Test: Create enclave registry
#[test]
fun test_create_enclave_registry() {
    let mut scenario = ts::begin(ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, ADMIN);
        nautilus_oracle::init_for_testing(ts::ctx(&mut scenario));
    };

    // Create enclave registry
    {
        ts::next_tx(&mut scenario, ADMIN);
        let admin_cap = ts::take_from_sender<AdminCapability>(&scenario);

        let pcr0 = create_pcr();
        let pcr1 = create_pcr();
        let pcr2 = create_pcr();

        nautilus_oracle::create_enclave_registry(
            pcr0,
            pcr1,
            pcr2,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        sui::transfer::public_transfer(admin_cap, ADMIN);
    };

    // Verify registry exists
    {
        ts::next_tx(&mut scenario, ADMIN);
        let registry = ts::take_shared<EnclaveRegistry>(&scenario);

        // Check PCRs
        let (retrieved_pcr0, retrieved_pcr1, retrieved_pcr2) = nautilus_oracle::get_registry_pcrs(&registry);
        assert!(vector::length(&retrieved_pcr0) == 48, 0);
        assert!(vector::length(&retrieved_pcr1) == 48, 1);
        assert!(vector::length(&retrieved_pcr2) == 48, 2);

        // Enclave should not be registered yet
        assert!(!nautilus_oracle::is_enclave_registered(&registry), 3);

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Register enclave key
#[test]
fun test_register_enclave_key() {
    let mut scenario = ts::begin(ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, ADMIN);
        nautilus_oracle::init_for_testing(ts::ctx(&mut scenario));
    };

    // Create registry
    {
        ts::next_tx(&mut scenario, ADMIN);
        let admin_cap = ts::take_from_sender<AdminCapability>(&scenario);

        let pcr0 = create_pcr();
        let pcr1 = create_pcr();
        let pcr2 = create_pcr();

        nautilus_oracle::create_enclave_registry(
            pcr0,
            pcr1,
            pcr2,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        sui::transfer::public_transfer(admin_cap, ADMIN);
    };

    // Register enclave key
    {
        ts::next_tx(&mut scenario, ADMIN);
        let mut registry = ts::take_shared<EnclaveRegistry>(&scenario);
        let admin_cap = ts::take_from_sender<AdminCapability>(&scenario);

        let mut public_key = vector::empty<u8>();
        let mut i = 0;
        while (i < 32) {
            vector::push_back(&mut public_key, 2u8);
            i = i + 1;
        };

        let mut attestation_doc = vector::empty<u8>();
        i = 0;
        while (i < 100) {
            vector::push_back(&mut attestation_doc, 3u8);
            i = i + 1;
        };

        nautilus_oracle::register_enclave_key(
            &mut registry,
            public_key,
            attestation_doc,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        sui::transfer::public_transfer(admin_cap, ADMIN);
        ts::return_shared(registry);
    };

    // Verify registration
    {
        ts::next_tx(&mut scenario, ADMIN);
        let registry = ts::take_shared<EnclaveRegistry>(&scenario);

        assert!(nautilus_oracle::is_enclave_registered(&registry), 0);

        let key_option = nautilus_oracle::get_enclave_public_key(&registry);
        assert!(std::option::is_some(&key_option), 1);

        ts::return_shared(registry);
    };

    ts::end(scenario);
}

/// Test: Update PCR values
#[test]
fun test_update_pcr_values() {
    let mut scenario = ts::begin(ADMIN);

    // Initialize
    {
        ts::next_tx(&mut scenario, ADMIN);
        nautilus_oracle::init_for_testing(ts::ctx(&mut scenario));
    };

    // Create registry
    {
        ts::next_tx(&mut scenario, ADMIN);
        let admin_cap = ts::take_from_sender<AdminCapability>(&scenario);

        let pcr0 = create_pcr();
        let pcr1 = create_pcr();
        let pcr2 = create_pcr();

        nautilus_oracle::create_enclave_registry(
            pcr0,
            pcr1,
            pcr2,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        sui::transfer::public_transfer(admin_cap, ADMIN);
    };

    // Update PCR values
    {
        ts::next_tx(&mut scenario, ADMIN);
        let mut registry = ts::take_shared<EnclaveRegistry>(&scenario);
        let admin_cap = ts::take_from_sender<AdminCapability>(&scenario);

        let mut new_pcr0 = vector::empty<u8>();
        let mut i = 0;
        while (i < 48) {
            vector::push_back(&mut new_pcr0, 5u8);
            i = i + 1;
        };

        let new_pcr1 = create_pcr();
        let new_pcr2 = create_pcr();

        nautilus_oracle::update_pcr_values(
            &mut registry,
            new_pcr0,
            new_pcr1,
            new_pcr2,
            &admin_cap,
            ts::ctx(&mut scenario),
        );

        sui::transfer::public_transfer(admin_cap, ADMIN);
        ts::return_shared(registry);
    };

    ts::end(scenario);
}

