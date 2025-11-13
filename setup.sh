#!/bin/bash

# Aletheia Setup Script
# This script installs all dependencies and prepares the project for deployment

set -e  # Exit on error

echo "🚀 Aletheia Setup Script"
echo "========================"
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Step 1: Check prerequisites
echo "📋 Checking prerequisites..."

if ! command_exists node; then
    echo -e "${RED}❌ Node.js is not installed${NC}"
    echo "Please install Node.js from https://nodejs.org/"
    exit 1
fi

if ! command_exists npm; then
    echo -e "${RED}❌ npm is not installed${NC}"
    echo "Please install npm"
    exit 1
fi

if ! command_exists sui; then
    echo -e "${RED}❌ Sui CLI is not installed${NC}"
    echo "Please install from https://docs.sui.io/guides/developer/getting-started/sui-install"
    exit 1
fi

if ! command_exists mongod; then
    echo -e "${YELLOW}⚠️  MongoDB is not installed${NC}"
    echo "Install MongoDB from https://www.mongodb.com/try/download/community"
fi

echo -e "${GREEN}✅ All prerequisites met${NC}"
echo ""

# Step 2: Install Frontend Dependencies
echo "📦 Installing frontend dependencies..."
cd frontend

if [ -f "package.json" ]; then
    npm install
    npm install @radix-ui/react-avatar @radix-ui/react-switch
    echo -e "${GREEN}✅ Frontend dependencies installed${NC}"
else
    echo -e "${RED}❌ frontend/package.json not found${NC}"
    exit 1
fi

cd ..
echo ""

# Step 3: Install Backend Dependencies
echo "📦 Installing backend dependencies..."
cd backend

if [ -f "package.json" ]; then
    npm install
    echo -e "${GREEN}✅ Backend dependencies installed${NC}"
else
    echo -e "${RED}❌ backend/package.json not found${NC}"
    exit 1
fi

cd ..
echo ""

# Step 4: Build Smart Contracts
echo "🔨 Building smart contracts..."
cd contracts

if [ -f "Move.toml" ]; then
    sui move build
    echo -e "${GREEN}✅ Smart contracts built successfully${NC}"
else
    echo -e "${RED}❌ contracts/Move.toml not found${NC}"
    exit 1
fi

cd ..
echo ""

# Step 5: Create environment files if they don't exist
echo "📝 Setting up environment files..."

if [ ! -f "backend/.env" ]; then
    cat > backend/.env << 'EOF'
# Sui Network
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=

# MongoDB
MONGODB_URI=mongodb://localhost:27017/aletheia

# Server
PORT=4001
POLLING_INTERVAL_MS=5000

# Oracle
ORACLE_ADDRESS=
EOF
    echo -e "${YELLOW}⚠️  Created backend/.env - Please fill in PACKAGE_ID and ORACLE_ADDRESS${NC}"
else
    echo -e "${GREEN}✅ backend/.env already exists${NC}"
fi

if [ ! -f "frontend/.env.local" ]; then
    cat > frontend/.env.local << 'EOF'
# Sui Network
NEXT_PUBLIC_SUI_RPC_URL=https://fullnode.testnet.sui.io:443
NEXT_PUBLIC_PACKAGE_ID=
NEXT_PUBLIC_COMMENT_REGISTRY_ID=

# Backend API
NEXT_PUBLIC_API_URL=http://localhost:4001

# Walrus Storage
NEXT_PUBLIC_WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
NEXT_PUBLIC_WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space

# Oracle
NEXT_PUBLIC_ORACLE_ADDRESS=
EOF
    echo -e "${YELLOW}⚠️  Created frontend/.env.local - Please fill in required values${NC}"
else
    echo -e "${GREEN}✅ frontend/.env.local already exists${NC}"
fi

echo ""

# Step 6: Summary
echo "✨ Setup Complete!"
echo "=================="
echo ""
echo -e "${GREEN}Next steps:${NC}"
echo ""
echo "1. Deploy smart contracts:"
echo "   cd contracts"
echo "   sui client publish --gas-budget 100000000"
echo ""
echo "2. Update environment files with deployment IDs:"
echo "   - backend/.env"
echo "   - frontend/.env.local"
echo ""
echo "3. Start MongoDB (if not running):"
echo "   mongod --dbpath /data/db"
echo ""
echo "4. Start the backend (Terminal 1):"
echo "   cd backend && npm run dev"
echo ""
echo "5. Start the frontend (Terminal 2):"
echo "   cd frontend && npm run dev"
echo ""
echo "6. Open http://localhost:3000"
echo ""
echo -e "${YELLOW}📖 See DEPLOYMENT_GUIDE.md for detailed instructions${NC}"
echo ""
