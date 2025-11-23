#!/bin/bash
set -e

echo "🧹 Cleaning up Nitro Enclaves environment..."

# 1. Terminate all running enclaves
echo "Killing all enclaves..."
nitro-cli terminate-enclave --all || true

# 2. Stop the allocator service
echo "Stopping allocator service..."
sudo systemctl stop nitro-enclaves-allocator.service || true

# 3. Reload the kernel module (hard reset)
echo "Reloading kernel module..."
sudo rmmod nitro_enclaves || true
sudo modprobe nitro_enclaves

# 4. Restart the allocator service
echo "Starting allocator service..."
sudo systemctl start nitro-enclaves-allocator.service

# 5. Verify status
echo "Verifying status..."
systemctl status nitro-enclaves-allocator.service --no-pager
ls -l /dev/nitro_enclaves

echo "✅ Environment reset complete."
