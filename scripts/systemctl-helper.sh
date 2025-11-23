#!/bin/bash
# Systemctl Service Management Helper Script

SERVICE_NAME="${1:-}"

if [ -z "$SERVICE_NAME" ]; then
    echo "=========================================="
    echo "Systemctl Service Management Helper"
    echo "=========================================="
    echo ""
    echo "Usage: $0 <service-name> [command]"
    echo ""
    echo "Commands:"
    echo "  stop      - Stop the service"
    echo "  start     - Start the service"
    echo "  restart   - Restart the service"
    echo "  status    - Check service status"
    echo "  enable    - Enable service on boot"
    echo "  disable   - Disable service on boot"
    echo "  logs      - View service logs"
    echo ""
    echo "Examples:"
    echo "  $0 nautilus-oracle stop"
    echo "  $0 docker restart"
    echo "  $0 nautilus-oracle status"
    echo ""
    echo "=========================================="
    echo "Common Services in this project:"
    echo "  - nautilus-oracle"
    echo "  - docker"
    echo "  - nitro-enclaves-allocator.service"
    echo "=========================================="
    echo ""
    echo "All running services:"
    systemctl list-units --type=service --state=running | head -20
    exit 0
fi

COMMAND="${2:-status}"

case "$COMMAND" in
    stop)
        echo "Stopping $SERVICE_NAME..."
        sudo systemctl stop "$SERVICE_NAME"
        echo "✓ Service stopped"
        sudo systemctl status "$SERVICE_NAME" --no-pager -l
        ;;
    start)
        echo "Starting $SERVICE_NAME..."
        sudo systemctl start "$SERVICE_NAME"
        echo "✓ Service started"
        sudo systemctl status "$SERVICE_NAME" --no-pager -l
        ;;
    restart)
        echo "Restarting $SERVICE_NAME..."
        sudo systemctl restart "$SERVICE_NAME"
        echo "✓ Service restarted"
        sudo systemctl status "$SERVICE_NAME" --no-pager -l
        ;;
    status)
        sudo systemctl status "$SERVICE_NAME" -l
        ;;
    enable)
        echo "Enabling $SERVICE_NAME to start on boot..."
        sudo systemctl enable "$SERVICE_NAME"
        echo "✓ Service enabled"
        ;;
    disable)
        echo "Disabling $SERVICE_NAME from starting on boot..."
        sudo systemctl disable "$SERVICE_NAME"
        echo "✓ Service disabled"
        ;;
    logs)
        echo "Viewing logs for $SERVICE_NAME (Press Ctrl+C to exit)..."
        sudo journalctl -u "$SERVICE_NAME" -f
        ;;
    *)
        echo "Unknown command: $COMMAND"
        echo "Valid commands: stop, start, restart, status, enable, disable, logs"
        exit 1
        ;;
esac


