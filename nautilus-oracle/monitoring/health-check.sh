#!/bin/bash
# Nautilus Oracle Health Check Script
# Monitors enclave and proxy health, sends alerts if unhealthy

set -e

# Configuration
PROXY_URL="${PROXY_URL:-http://localhost:8080}"
SNS_TOPIC_ARN="${SNS_TOPIC_ARN:-}"
ALERT_ON_FAILURE="${ALERT_ON_FAILURE:-true}"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Log function
log() {
    echo -e "[$(date +'%Y-%m-%d %H:%M:%S')] $1"
}

# Send SNS alert
send_alert() {
    local message="$1"
    if [ -n "$SNS_TOPIC_ARN" ] && [ "$ALERT_ON_FAILURE" = "true" ]; then
        aws sns publish \
            --topic-arn "$SNS_TOPIC_ARN" \
            --subject "Nautilus Oracle Health Alert" \
            --message "$message"
    fi
}

# Check proxy health
check_proxy() {
    log "Checking proxy health..."
    if curl -sf "$PROXY_URL/health" > /dev/null 2>&1; then
        log "${GREEN}✓ Proxy is healthy${NC}"
        return 0
    else
        log "${RED}✗ Proxy is unhealthy${NC}"
        send_alert "Nautilus proxy is unhealthy or unreachable at $PROXY_URL"
        return 1
    fi
}

# Check enclave health
check_enclave() {
    log "Checking enclave health..."

    local response=$(curl -sf "$PROXY_URL/health" 2>/dev/null)
    if [ -z "$response" ]; then
        log "${RED}✗ Could not get enclave health${NC}"
        return 1
    fi

    local status=$(echo "$response" | jq -r '.enclave.status' 2>/dev/null)
    if [ "$status" = "healthy" ]; then
        log "${GREEN}✓ Enclave is healthy${NC}"

        # Check individual components
        local checks=$(echo "$response" | jq -r '.enclave.checks // []' 2>/dev/null)
        if [ -n "$checks" ] && [ "$checks" != "[]" ]; then
            echo "$response" | jq -r '.enclave.checks[] | "  - \(.[0]): \(if .[1] then "✓" else "✗" end)"' 2>/dev/null
        fi
        return 0
    else
        log "${RED}✗ Enclave is unhealthy: $status${NC}"
        send_alert "Nautilus enclave is unhealthy: $status"
        return 1
    fi
}

# Check enclave running
check_enclave_running() {
    log "Checking if enclave is running..."

    local enclaves=$(nitro-cli describe-enclaves 2>/dev/null)
    if [ -z "$enclaves" ] || [ "$enclaves" = "[]" ]; then
        log "${RED}✗ No enclaves are running${NC}"
        send_alert "Nautilus enclave is not running"
        return 1
    fi

    local state=$(echo "$enclaves" | jq -r '.[0].State' 2>/dev/null)
    if [ "$state" = "RUNNING" ]; then
        local enclave_id=$(echo "$enclaves" | jq -r '.[0].EnclaveID' 2>/dev/null)
        local memory=$(echo "$enclaves" | jq -r '.[0].MemoryMiB' 2>/dev/null)
        local cpus=$(echo "$enclaves" | jq -r '.[0].NumberOfCPUs' 2>/dev/null)

        log "${GREEN}✓ Enclave is running${NC}"
        log "  ID: $enclave_id"
        log "  Memory: ${memory}MB"
        log "  CPUs: $cpus"
        return 0
    else
        log "${RED}✗ Enclave state: $state${NC}"
        send_alert "Nautilus enclave is in unexpected state: $state"
        return 1
    fi
}

# Check attestation capability
check_attestation() {
    log "Checking attestation capability..."

    local response=$(curl -sf "$PROXY_URL/attestation" 2>/dev/null)
    if [ -z "$response" ]; then
        log "${RED}✗ Could not get attestation${NC}"
        send_alert "Nautilus enclave cannot generate attestations"
        return 1
    fi

    local has_doc=$(echo "$response" | jq -r '.attestation_document' 2>/dev/null)
    local has_key=$(echo "$response" | jq -r '.public_key' 2>/dev/null)

    if [ -n "$has_doc" ] && [ "$has_doc" != "null" ] && [ -n "$has_key" ] && [ "$has_key" != "null" ]; then
        log "${GREEN}✓ Attestation generation working${NC}"
        return 0
    else
        log "${RED}✗ Attestation generation failed${NC}"
        send_alert "Nautilus enclave attestation generation failed"
        return 1
    fi
}

# Main health check
main() {
    log "========================================="
    log "Nautilus Oracle Health Check"
    log "========================================="

    local all_healthy=true

    # Run checks
    check_enclave_running || all_healthy=false
    check_proxy || all_healthy=false
    check_enclave || all_healthy=false
    check_attestation || all_healthy=false

    log "========================================="
    if [ "$all_healthy" = true ]; then
        log "${GREEN}Overall Status: HEALTHY ✓${NC}"
        exit 0
    else
        log "${RED}Overall Status: UNHEALTHY ✗${NC}"
        exit 1
    fi
}

# Run main function
main
