#!/bin/bash

# Aletheia Run All Services Script
# Starts all services without deploying contracts (assumes contracts are already deployed)

set -e

echo "🚀 Aletheia Run All Services"
echo "============================"
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print status
print_status() {
    echo -e "${GREEN}✅${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠️${NC} $1"
}

print_error() {
    echo -e "${RED}❌${NC} $1"
}

print_info() {
    echo -e "${BLUE}ℹ️${NC} $1"
}

# Function to get value from env file
get_env_var() {
    local file=$1
    local key=$2
    
    if [ -f "$file" ]; then
        grep "^${key}=" "$file" 2>/dev/null | cut -d'=' -f2- | sed 's/^[[:space:]]*//;s/[[:space:]]*$//' || echo ""
    else
        echo ""
    fi
}

# Function to cleanup background processes on exit
cleanup() {
    echo ""
    print_warning "Stopping all services..."
    if [ ! -z "$BACKEND_PID" ]; then
        kill -TERM $BACKEND_PID 2>/dev/null || true
    fi
    if [ ! -z "$ORACLE_PID" ]; then
        kill -TERM $ORACLE_PID 2>/dev/null || true
    fi
    if [ ! -z "$FRONTEND_PID" ]; then
        kill -TERM $FRONTEND_PID 2>/dev/null || true
    fi
    # Wait a moment for graceful shutdown
    sleep 1
    # Force kill any remaining processes
    if [ ! -z "$BACKEND_PID" ]; then
        kill -KILL $BACKEND_PID 2>/dev/null || true
    fi
    if [ ! -z "$ORACLE_PID" ]; then
        kill -KILL $ORACLE_PID 2>/dev/null || true
    fi
    if [ ! -z "$FRONTEND_PID" ]; then
        kill -KILL $FRONTEND_PID 2>/dev/null || true
    fi
    print_status "Services stopped"
}

# Set trap to cleanup on exit
trap cleanup EXIT INT TERM

# Step 1: Check prerequisites
echo "📋 Step 1: Checking prerequisites..."
echo ""

if ! command -v node &> /dev/null; then
    print_error "Node.js not found. Please install Node.js 18+"
    exit 1
fi
print_status "Node.js found: $(node --version)"

echo ""

# Step 2: Verify environment configuration
echo "📋 Step 2: Verifying environment configuration..."
echo ""

# Check for PACKAGE_ID in root .env or backend/.env
PACKAGE_ID=$(get_env_var .env "PACKAGE_ID")
if [ -z "$PACKAGE_ID" ]; then
    PACKAGE_ID=$(get_env_var backend/.env "PACKAGE_ID")
fi

if [ -z "$PACKAGE_ID" ]; then
    print_warning "PACKAGE_ID not found in .env files"
    print_info "Make sure contracts are deployed and PACKAGE_ID is set in .env or backend/.env"
else
    print_status "Found PACKAGE_ID: $PACKAGE_ID"
fi

# Detect network from environment or default to testnet
SUI_NETWORK=$(get_env_var frontend/.env.local "NEXT_PUBLIC_SUI_NETWORK")
if [ -z "$SUI_NETWORK" ]; then
    SUI_NETWORK="testnet"
    print_info "Using default network: $SUI_NETWORK"
else
    print_status "Detected network: $SUI_NETWORK"
fi

echo ""

# Step 3: Install dependencies
echo "📋 Step 3: Installing dependencies..."
echo ""

if [ ! -d backend/node_modules ]; then
    print_info "Installing backend dependencies..."
    cd backend && npm install && cd ..
    print_status "Backend dependencies installed"
else
    print_status "Backend dependencies already installed"
fi

if [ ! -d oracle/node_modules ]; then
    print_info "Installing oracle dependencies..."
    cd oracle && npm install && cd ..
    print_status "Oracle dependencies installed"
else
    print_status "Oracle dependencies already installed"
fi

if [ ! -d frontend/node_modules ]; then
    print_info "Installing frontend dependencies..."
    cd frontend && npm install && cd ..
    print_status "Frontend dependencies installed"
else
    print_status "Frontend dependencies already installed"
fi

echo ""

# Step 4: Build services
echo "📋 Step 4: Building services..."
echo ""

if [ ! -d backend/dist ]; then
    print_info "Building backend..."
    cd backend && npm run build && cd ..
    print_status "Backend built"
else
    print_status "Backend already built"
fi

if [ ! -d oracle/dist ]; then
    print_info "Building oracle..."
    cd oracle && npm run build && cd ..
    print_status "Oracle built"
else
    print_status "Oracle already built"
fi

echo ""

# Step 5: Check MongoDB
echo "📋 Step 5: Checking MongoDB..."
echo ""

MONGODB_RUNNING=false

# Check if MongoDB is running locally
if pgrep -x "mongod" > /dev/null; then
    print_status "MongoDB process is running"
    MONGODB_RUNNING=true
else
    print_warning "MongoDB is not running"
    echo ""
    echo "Options to start MongoDB:"
    echo "  1. Local: mongod --dbpath /data/db"
    echo "  2. MongoDB Atlas: Update MONGODB_URI in backend/.env"
    echo ""
    read -p "Continue anyway? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

echo ""

# Step 6: Check required environment variables for oracle
echo "📋 Step 6: Checking oracle environment variables..."
echo ""

ORACLE_ENABLED=true
MISSING_VARS=()

if [ ! -f oracle/.env ]; then
    MISSING_VARS+=("oracle/.env file")
else
    if ! grep -q "ORACLE_PRIVATE_KEY=" oracle/.env 2>/dev/null || [ -z "$(grep ORACLE_PRIVATE_KEY oracle/.env | cut -d'=' -f2)" ]; then
        MISSING_VARS+=("ORACLE_PRIVATE_KEY in oracle/.env")
    fi

    if ! grep -q "OPENAI_API_KEY=" oracle/.env 2>/dev/null || [ -z "$(grep OPENAI_API_KEY oracle/.env | cut -d'=' -f2)" ]; then
        print_warning "OPENAI_API_KEY not set in oracle/.env - Oracle service will be disabled"
        ORACLE_ENABLED=false
    fi
fi

if [ ${#MISSING_VARS[@]} -gt 0 ]; then
    print_error "Missing required environment variables:"
    for var in "${MISSING_VARS[@]}"; do
        echo "  - $var"
    done
    echo ""
    echo "Please configure these before starting services."
    echo ""
    echo "To generate oracle key:"
    echo "  sui client new-address ed25519"
    echo "  sui keytool export <oracle-address>"
    echo ""
    exit 1
fi

if [ "$ORACLE_ENABLED" = true ]; then
    print_status "All oracle environment variables are set"
else
    print_warning "Oracle service will be disabled (missing OPENAI_API_KEY)"
fi
echo ""

# Step 7: Start all services
echo "📋 Step 7: Starting all services..."
echo ""

# Get the actual backend port from env file
ACTUAL_BACKEND_PORT=$(get_env_var backend/.env "PORT")
ACTUAL_BACKEND_PORT=${ACTUAL_BACKEND_PORT:-"4001"}

print_info "Starting backend service..."
cd backend
npm run dev &
BACKEND_PID=$!
cd ..
print_status "Backend started (PID: $BACKEND_PID, Port: $ACTUAL_BACKEND_PORT)"

sleep 2

if [ "$ORACLE_ENABLED" = true ]; then
    print_info "Starting oracle service..."
    cd oracle
    npm run start &
    ORACLE_PID=$!
    cd ..
    print_status "Oracle started (PID: $ORACLE_PID)"
else
    print_warning "Oracle service disabled (missing OPENAI_API_KEY)"
fi

sleep 2

print_info "Starting frontend service..."
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..
print_status "Frontend started (PID: $FRONTEND_PID, Port: 3000)"

echo ""
echo "🎉 Services started successfully!"
echo ""
echo "📊 Service Status:"
echo "  ✅ Backend API:    http://localhost:${ACTUAL_BACKEND_PORT}"
if [ "$ORACLE_ENABLED" = true ]; then
    echo "  ✅ Oracle Service: Running"
else
    echo "  ⚠️  Oracle Service: Disabled (add OPENAI_API_KEY to enable)"
fi
echo "  ✅ Frontend:       http://localhost:3000"
echo ""
if [ ! -z "$PACKAGE_ID" ]; then
    echo "📝 Package Information:"
    echo "  📦 Package ID: $PACKAGE_ID"
    echo "  🌐 Network: $SUI_NETWORK"
    echo "  🔍 SuiScan: https://suiscan.xyz/${SUI_NETWORK}/object/$PACKAGE_ID"
    echo ""
fi
echo "⚠️  Press Ctrl+C to stop all services"
echo ""

# Wait for all background processes
wait

