# Makefile for Nautilus Oracle enclave builds

.PHONY: build build-enclave run clean test

# Build the Docker image
build:
	@if [ -z "$${OPENAI_API_KEY}" ]; then echo "❌ Error: OPENAI_API_KEY is not set"; exit 1; fi
	@if [ -z "$${SUI_RPC_URL}" ]; then echo "❌ Error: SUI_RPC_URL is not set"; exit 1; fi
	docker build \
		--build-arg OPENAI_API_KEY="$${OPENAI_API_KEY}" \
		--build-arg WALRUS_AGGREGATOR_URL="$${WALRUS_AGGREGATOR_URL}" \
		--build-arg SUI_RPC_URL="$${SUI_RPC_URL}" \
		--build-arg PACKAGE_ID="$${PACKAGE_ID}" \
		--build-arg ORACLE_CAP_ID="$${ORACLE_CAP_ID}" \
		-t nautilus-oracle:latest .

# Build the Nitro Enclave image (.eif)
# Requires: AWS Nitro CLI installed
build-enclave: build
	nitro-cli build-enclave \
		--docker-uri nautilus-oracle:latest \
		--output-file oracle.eif | tee build-output.txt
	@echo ""
	@echo "✅ Enclave built successfully!"
	@echo "📋 PCR values saved to build-output.txt"
	@echo ""
	@echo "Extract PCR values:"
	@grep "PCR" build-output.txt

# Run locally for testing (not in enclave)
run:
	docker run --rm -p 3000:3000 \
		-e OPENAI_API_KEY="${OPENAI_API_KEY}" \
		-e WALRUS_AGGREGATOR_URL="${WALRUS_AGGREGATOR_URL}" \
		-e SUI_RPC_URL="${SUI_RPC_URL}" \
		-e PACKAGE_ID="${PACKAGE_ID}" \
		-e ORACLE_CAP_ID="${ORACLE_CAP_ID}" \
		nautilus-oracle:latest

# Run the enclave on Nitro-enabled EC2
# Requires: EC2 instance with Nitro Enclave support
run-enclave:
	nitro-cli run-enclave \
		--eif-path oracle.eif \
		--memory 2048 \
		--cpu-count 2 \
		--enclave-cid 16 \
		--debug-mode

# Stop running enclave
stop-enclave:
	nitro-cli terminate-enclave --all

# View enclave console logs
logs:
	nitro-cli console --enclave-id $$(nitro-cli describe-enclaves | jq -r '.[0].EnclaveID')

# Clean build artifacts
clean:
	rm -f oracle.eif build-output.txt
	docker rmi nautilus-oracle:latest || true

# Run Rust tests
test:
	cargo test
