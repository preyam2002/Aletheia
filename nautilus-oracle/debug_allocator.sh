#!/bin/bash
set -e

echo "🔍 Starting Enclave Allocator Debug..."
echo "========================================"

echo -e "\n1. Checking Nitro Enclaves Allocator Service Status:"
systemctl status nitro-enclaves-allocator.service --no-pager || echo "⚠️ Service is not running or failed"

echo -e "\n2. Checking Allocator Configuration (/etc/nitro_enclaves/allocator.yaml):"
if [ -f /etc/nitro_enclaves/allocator.yaml ]; then
    cat /etc/nitro_enclaves/allocator.yaml
else
    echo "❌ Config file not found!"
fi

echo -e "\n3. Checking for Running Enclaves:"
nitro-cli describe-enclaves || echo "❌ Failed to describe enclaves"

echo -e "\n4. Checking CPU Allocation (lscpu):"
lscpu | grep -E "On-line|Off-line"

echo -e "\n5. Checking Hugepages (Memory):"
grep Huge /proc/meminfo

echo -e "\n6. Checking Kernel Modules:"
lsmod | grep nitro

echo -e "\n========================================"
echo "✅ Debug check complete."
