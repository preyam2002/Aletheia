#!/bin/bash
# Script to list all processes on an EC2 instance

echo "=========================================="
echo "EC2 Process Listing Utility"
echo "=========================================="
echo ""

# Option 1: List all processes with detailed info
echo "1. All processes (ps aux):"
echo "----------------------------------------"
ps aux | head -20
echo ""
echo "(Showing first 20 processes. Use 'ps aux' for full list)"
echo ""

# Option 2: List processes in tree format
echo "2. Process tree (pstree):"
echo "----------------------------------------"
if command -v pstree &> /dev/null; then
    pstree -p
else
    echo "pstree not installed. Install with: sudo yum install psmisc (Amazon Linux) or sudo apt-get install psmisc (Ubuntu)"
fi
echo ""

# Option 3: List systemd services
echo "3. Systemd services:"
echo "----------------------------------------"
systemctl list-units --type=service --state=running | head -20
echo ""

# Option 4: List processes by user
echo "4. Processes by user:"
echo "----------------------------------------"
ps aux | awk '{print $1}' | sort | uniq -c | sort -rn | head -10
echo ""

# Option 5: Top processes by CPU
echo "5. Top 10 processes by CPU usage:"
echo "----------------------------------------"
ps aux --sort=-%cpu | head -11
echo ""

# Option 6: Top processes by memory
echo "6. Top 10 processes by memory usage:"
echo "----------------------------------------"
ps aux --sort=-%mem | head -11
echo ""

# Option 7: List specific service (if running)
echo "7. Common service processes:"
echo "----------------------------------------"
for service in docker nitro-enclaves-allocator nautilus-oracle; do
    if pgrep -f "$service" > /dev/null; then
        echo "✓ $service is running:"
        ps aux | grep -E "$service" | grep -v grep
    else
        echo "✗ $service is not running"
    fi
done
echo ""

echo "=========================================="
echo "Quick Commands:"
echo "  ps aux                    - List all processes"
echo "  ps aux | grep <name>      - Find specific process"
echo "  top                       - Interactive process viewer"
echo "  htop                      - Enhanced interactive viewer (if installed)"
echo "  systemctl status <name>   - Check specific service status"
echo "  pgrep -a <name>           - Find process by name"
echo "=========================================="





