#!/bin/bash
# Setup network proxy for Nitro Enclave outbound connections
# This creates traffic forwarders that allow the enclave to reach external services

set -e

ENCLAVE_CID=$(sudo nitro-cli describe-enclaves | jq -r '.[0].EnclaveCID')

if [ "$ENCLAVE_CID" = "null" ] || [ -z "$ENCLAVE_CID" ]; then
    echo "❌ No enclave running"
    exit 1
fi

echo "Setting up network proxies for enclave CID: $ENCLAVE_CID"

# Install Python 3 if needed (for traffic_forwarder.py)
if ! command -v python3 &> /dev/null; then
    sudo yum install -y python3
fi

# Copy traffic forwarder script
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ ! -f "$SCRIPT_DIR/traffic_forwarder.py" ]; then
    # Create a simple traffic forwarder
    cat > "$SCRIPT_DIR/traffic_forwarder.py" << 'PYEOF'
#!/usr/bin/env python3
import socket
import sys
import threading

def forward(source, destination):
    while True:
        try:
            data = source.recv(4096)
            if not data:
                break
            destination.sendall(data)
        except:
            break
    source.close()
    destination.close()

def server(local_ip, local_port, remote_cid, remote_port):
    dock_socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    dock_socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    dock_socket.bind((local_ip, local_port))
    dock_socket.listen(5)
    
    while True:
        client_socket, _ = dock_socket.accept()
        server_socket = socket.socket(socket.AF_VSOCK, socket.SOCK_STREAM)
        try:
            server_socket.connect((remote_cid, remote_port))
            threading.Thread(target=forward, args=(client_socket, server_socket)).start()
            threading.Thread(target=forward, args=(server_socket, client_socket)).start()
        except Exception as e:
            print(f"Error: {e}")
            client_socket.close()
            server_socket.close()

if __name__ == '__main__':
    local_ip = sys.argv[1]
    local_port = int(sys.argv[2])
    remote_cid = int(sys.argv[3])
    remote_port = int(sys.argv[4])
    server(local_ip, local_port, remote_cid, remote_port)
PYEOF
    chmod +x "$SCRIPT_DIR/traffic_forwarder.py"
fi

# Create systemd service for traffic forwarders
sudo tee /etc/systemd/system/nautilus-traffic-forwarder.service > /dev/null <<EOF
[Unit]
Description=Nautilus Traffic Forwarder for External Services
After=network.target

[Service]
Type=simple
ExecStart=/bin/bash -c 'python3 $SCRIPT_DIR/traffic_forwarder.py 127.0.0.64 443 $ENCLAVE_CID 8001 & python3 $SCRIPT_DIR/traffic_forwarder.py 127.0.0.65 443 $ENCLAVE_CID 8002 & python3 $SCRIPT_DIR/traffic_forwarder.py 127.0.0.66 443 $ENCLAVE_CID 8003 & wait'
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

# Create socat proxies for external services (simpler approach)
sudo tee /etc/systemd/system/nautilus-openai-proxy.service > /dev/null <<EOF
[Unit]
Description=Nautilus OpenAI Proxy
After=network.target

[Service]
Type=simple
ExecStart=/usr/bin/socat VSOCK-LISTEN:8001,reuseaddr,fork TCP:api.openai.com:443
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo tee /etc/systemd/system/nautilus-walrus-proxy.service > /dev/null <<EOF
[Unit]
Description=Nautilus Walrus Proxy
After=network.target

[Service]
Type=simple
ExecStart=/usr/bin/socat VSOCK-LISTEN:8002,reuseaddr,fork TCP:aggregator.walrus-testnet.walrus.space:443
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo tee /etc/systemd/system/nautilus-sui-proxy.service > /dev/null <<EOF
[Unit]
Description=Nautilus Sui RPC Proxy
After=network.target

[Service]
Type=simple
ExecStart=/usr/bin/socat VSOCK-LISTEN:8003,reuseaddr,fork TCP:fullnode.testnet.sui.io:443
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

# Enable and start services
sudo systemctl daemon-reload
sudo systemctl enable nautilus-openai-proxy
sudo systemctl enable nautilus-walrus-proxy
sudo systemctl enable nautilus-sui-proxy
sudo systemctl start nautilus-openai-proxy
sudo systemctl start nautilus-walrus-proxy
sudo systemctl start nautilus-sui-proxy

echo "✅ Network proxies started"
echo "OpenAI: VSOCK port 8001 -> api.openai.com:443"
echo "Walrus: VSOCK port 8002 -> aggregator.walrus-testnet.walrus.space:443"
echo "Sui:    VSOCK port 8003 -> fullnode.testnet.sui.io:443"

