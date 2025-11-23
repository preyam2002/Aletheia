#!/bin/bash
# Setup CloudWatch monitoring for Nautilus Oracle

set -e

echo "📊 Setting up CloudWatch monitoring for Nautilus Oracle"

# Install CloudWatch agent
echo "Installing CloudWatch agent..."
wget https://s3.amazonaws.com/amazoncloudwatch-agent/amazon_linux/amd64/latest/amazon-cloudwatch-agent.rpm
sudo rpm -U ./amazon-cloudwatch-agent.rpm

# Copy configuration
echo "Configuring CloudWatch agent..."
sudo cp cloudwatch-config.json /opt/aws/amazon-cloudwatch-agent/etc/

# Start CloudWatch agent
echo "Starting CloudWatch agent..."
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
    -a fetch-config \
    -m ec2 \
    -s \
    -c file:/opt/aws/amazon-cloudwatch-agent/etc/cloudwatch-config.json

# Create SNS topic for alerts
echo "Creating SNS topic for alerts..."
TOPIC_ARN=$(aws sns create-topic --name nautilus-oracle-alerts --query 'TopicArn' --output text)
echo "SNS Topic created: $TOPIC_ARN"

# Subscribe email to SNS topic (optional)
read -p "Enter email for alerts (or leave blank): " EMAIL
if [ -n "$EMAIL" ]; then
    aws sns subscribe --topic-arn "$TOPIC_ARN" --protocol email --notification-endpoint "$EMAIL"
    echo "Confirmation email sent to $EMAIL"
fi

# Create CloudWatch alarms
echo "Creating CloudWatch alarms..."

# Alarm: High CPU usage
aws cloudwatch put-metric-alarm \
    --alarm-name "nautilus-oracle-high-cpu" \
    --alarm-description "Alert when CPU usage is high" \
    --metric-name CPUUtilization \
    --namespace AWS/EC2 \
    --statistic Average \
    --period 300 \
    --threshold 80 \
    --comparison-operator GreaterThanThreshold \
    --evaluation-periods 2 \
    --alarm-actions "$TOPIC_ARN" \
    --dimensions Name=InstanceId,Value=$(ec2-metadata --instance-id | cut -d ' ' -f 2)

# Alarm: High memory usage
aws cloudwatch put-metric-alarm \
    --alarm-name "nautilus-oracle-high-memory" \
    --alarm-description "Alert when memory usage is high" \
    --metric-name MEM_USED \
    --namespace Nautilus/Oracle \
    --statistic Average \
    --period 300 \
    --threshold 85 \
    --comparison-operator GreaterThanThreshold \
    --evaluation-periods 2 \
    --alarm-actions "$TOPIC_ARN"

# Setup cron job for health checks
echo "Setting up health check cron job..."
HEALTH_CHECK_SCRIPT="/home/ec2-user/nautilus-oracle/monitoring/health-check.sh"
chmod +x "$HEALTH_CHECK_SCRIPT"

(crontab -l 2>/dev/null; echo "*/5 * * * * $HEALTH_CHECK_SCRIPT >> /var/log/nautilus-health.log 2>&1") | crontab -

echo "✅ Monitoring setup complete!"
echo ""
echo "Monitoring resources created:"
echo "  - CloudWatch agent running"
echo "  - SNS topic: $TOPIC_ARN"
echo "  - CloudWatch alarms: nautilus-oracle-high-cpu, nautilus-oracle-high-memory"
echo "  - Health check cron job (every 5 minutes)"
echo ""
echo "View logs:"
echo "  - CloudWatch log group: /nautilus/oracle"
echo "  - Health check log: /var/log/nautilus-health.log"
