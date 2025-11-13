# Aletheia Complete Deployment Guide

## 🚀 Quick Start (5 Minutes)

This guide will get your full Aletheia prediction market with graph & comments running.

---

## Step 1: Install Dependencies

### Frontend
```bash
cd frontend
npm install @radix-ui/react-avatar @radix-ui/react-switch lucide-react
```

### Backend
```bash
cd backend
npm install
```

### Contracts
```bash
cd contracts
# Ensure Sui CLI is installed
sui --version
```

---

## Step 2: Deploy Smart Contracts

```bash
cd contracts

# Build contracts
sui move build

# Publish to testnet
sui client publish --gas-budget 100000000

# Save the output! You'll need:
# 1. Package ID
# 2. SimpleLMSRMarket registry object ID
# 3. CommentRegistry object ID
```

### Example Output:
```
Published Objects:
├─ PackageID: 0xabcd1234...
├─ SimpleLMSRMarket: 0xmarket123...
└─ CommentRegistry: 0xcomment456...
```

---

## Step 3: Configure Environment Variables

### Backend `.env`

Create `/backend/.env`:

```env
# Sui Network
SUI_RPC_URL=https://fullnode.testnet.sui.io:443
PACKAGE_ID=0xYOUR_PACKAGE_ID_HERE

# MongoDB
MONGODB_URI=mongodb://localhost:27017/aletheia

# Server
PORT=4001
POLLING_INTERVAL_MS=5000

# Oracle (for early resolution)
ORACLE_ADDRESS=YOUR_WALLET_ADDRESS
```

### Frontend `.env.local`

Create `/frontend/.env.local`:

```env
# Sui Network
NEXT_PUBLIC_SUI_RPC_URL=https://fullnode.testnet.sui.io:443
NEXT_PUBLIC_PACKAGE_ID=0xYOUR_PACKAGE_ID_HERE
NEXT_PUBLIC_COMMENT_REGISTRY_ID=0xYOUR_COMMENT_REGISTRY_ID

# Backend API
NEXT_PUBLIC_API_URL=http://localhost:4001

# Walrus Storage
NEXT_PUBLIC_WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
NEXT_PUBLIC_WALRUS_AGGREGATOR=https://aggregator.walrus-testnet.walrus.space

# Oracle
NEXT_PUBLIC_ORACLE_ADDRESS=YOUR_WALLET_ADDRESS
```

---

## Step 4: Start MongoDB

```bash
# Using local MongoDB
mongod --dbpath /path/to/data

# OR using MongoDB Atlas (cloud)
# Update MONGODB_URI in backend/.env with your Atlas connection string
```

---

## Step 5: Start Services

### Terminal 1 - Backend
```bash
cd backend
npm run dev
```

**Expected output:**
```
✅ MongoDB connected
✅ Backend API server running on port 4001
🚀 Event indexer started
   Tracking 9 event type(s)
```

### Terminal 2 - Frontend
```bash
cd frontend
npm run dev
```

**Expected output:**
```
✓ Ready in 3.2s
➜ Local: http://localhost:3000
```

---

## Step 6: Test the Application

### 1. Access the App
Open http://localhost:3000

### 2. Connect Wallet
- Click "Connect Wallet"
- Select Sui Wallet
- Approve connection

### 3. Create a Market
- Click "Create Market"
- Enter statement: "Will BTC reach $100k by end of 2024?"
- Upload evidence (optional JSON/text)
- Set close time & resolve time
- Click "Create Market"

### 4. Test Trading
- Select YES or NO
- Enter amount (e.g., 10 SUI)
- Click "Buy Shares"
- Approve transaction

### 5. Test Graph & Comments
- Click "View Graph & Comments" on any market
- Should open in new tab
- Post a comment
- Try upvoting
- Test premium encrypted comment (toggle switch, set price)

---

## Verification Checklist

### Smart Contracts ✓
- [ ] Contracts build without errors
- [ ] Published to Sui testnet
- [ ] Package ID saved
- [ ] CommentRegistry ID saved

### Backend ✓
- [ ] MongoDB running
- [ ] Backend starts on port 4001
- [ ] Event indexer tracking 9 types
- [ ] `/api/markets` returns data
- [ ] `/api/comments/:marketId` returns []

### Frontend ✓
- [ ] App loads at localhost:3000
- [ ] Wallet connects successfully
- [ ] Markets display
- [ ] Graph page opens in new tab
- [ ] Comments section visible

### Features ✓
- [ ] Create market works
- [ ] Buy shares works
- [ ] Market resolves
- [ ] Redeem winnings works
- [ ] Post comment works
- [ ] Upvote comment works
- [ ] Premium comment posts
- [ ] Purchase encrypted comment works

---

## Troubleshooting

### Issue: "Package ID not set"
**Solution:** Add `NEXT_PUBLIC_PACKAGE_ID` to `.env.local`

### Issue: "Failed to fetch comments"
**Solution:**
- Check backend is running on port 4001
- Verify `NEXT_PUBLIC_API_URL=http://localhost:4001`
- Check MongoDB is connected

### Issue: "Transaction failed"
**Solution:**
- Ensure wallet has SUI tokens
- Check gas budget (should be >100M MIST)
- Verify package ID is correct

### Issue: "Event indexer not working"
**Solution:**
- Check `PACKAGE_ID` in backend `.env`
- Verify Sui RPC URL is accessible
- Check MongoDB connection
- Review backend logs for errors

### Issue: "Comments not appearing"
**Solution:**
- Wait 10 seconds for indexer poll
- Check backend logs for event processing
- Verify `COMMENT_REGISTRY_ID` is correct
- Check transaction succeeded on Sui Explorer

### Issue: "Encrypted comments won't decrypt"
**Solution:**
- Verify you purchased access (check transaction)
- Wait for indexer to process purchase event
- Check you're logged in with correct wallet
- Review browser console for errors

---

## Architecture Overview

```
┌──────────────┐
│   Frontend   │  Next.js app on :3000
│   (Next.js)  │  - Market cards
│              │  - Graph visualization
│              │  - Comment section
└──────┬───────┘
       │
       ├─────────────────────────────┐
       │                             │
       ▼                             ▼
┌──────────────┐            ┌─────────────────┐
│  Sui Network │            │  Walrus Storage │
│              │            │                 │
│ - Markets    │            │ - Evidence      │
│ - Comments   │            │ - Comment text  │
│ - Upvotes    │            │                 │
└──────┬───────┘            └─────────────────┘
       │
       │ (events)
       ▼
┌──────────────┐
│   Backend    │  Express server on :4001
│  (Express)   │  - Event indexer
│              │  - REST API
│              │  - MongoDB connection
└──────┬───────┘
       │
       ▼
┌──────────────┐
│   MongoDB    │  Database on :27017
│              │  - Markets
│              │  - Trades
│              │  - Comments
│              │  - Event cursors
└──────────────┘
```

---

## API Endpoints

### Markets
```
GET  /api/markets              # List all markets
GET  /api/markets/:id          # Get market details
GET  /api/markets/:id/probability  # Get probability history
```

### Comments
```
GET  /api/comments/:marketId              # All comments for market
GET  /api/comments/comment/:commentId     # Single comment
GET  /api/comments/:marketId/top          # Top comments by upvotes
GET  /api/comments/author/:address        # Comments by author
GET  /api/comments/:marketId/stats        # Comment statistics
GET  /api/comments/access/:id/:user       # Check user access
```

### Users
```
GET  /api/users/:address       # User profile and stats
```

---

## Smart Contract Functions

### Markets (lmsr_simple.move)
```move
create_market(statement, close_time, resolve_time, walrus_cid, liquidity_param, funding, ctx)
buy_shares(market, shares, side, payment, ctx)
resolve_market(market, outcome, oracle_cap, ctx)
redeem_winning_shares(market, ctx)
```

### Comments (comments.move)
```move
post_comment(registry, market_id, walrus_cid, parent_id, ctx)
post_encrypted_comment(registry, market_id, walrus_cid, parent_id, unlock_price, ctx)
upvote_comment(registry, comment_id, ctx)
purchase_comment_access(registry, comment_id, payment, ctx)
delete_comment(registry, comment_id, ctx)
withdraw_earnings(registry, comment_id, ctx)
```

---

## Production Deployment

### Frontend (Vercel)
```bash
cd frontend

# Build
npm run build

# Deploy to Vercel
vercel --prod

# Set environment variables in Vercel dashboard
```

### Backend (Railway/Render)
```bash
cd backend

# Deploy to Railway or Render

# Set environment variables in platform dashboard
```

### Database (MongoDB Atlas)
```bash
# Create cluster at mongodb.com/cloud/atlas
# Get connection string
# Update MONGODB_URI in backend
```

---

## Monitoring & Maintenance

### Check Backend Health
```bash
curl http://localhost:4001/health
```

### View Indexer Logs
```bash
cd backend
npm run dev | grep "EVENT INDEXER"
```

### Query MongoDB
```bash
mongosh

use aletheia
db.markets.find()
db.comments.find()
db.trades.find()
```

### Check Sui Transactions
```bash
sui client object <MARKET_ID>
sui client events --package <PACKAGE_ID>
```

---

## Next Steps

1. **Add More Markets** - Create diverse prediction markets
2. **Test Premium Comments** - Post encrypted content and test purchases
3. **Invite Users** - Share your deployment URL
4. **Monitor Performance** - Watch backend logs for indexing speed
5. **Deploy to Production** - Follow production deployment steps
6. **Customize UI** - Modify colors, fonts, layouts
7. **Add Features** - Implement wish list items from docs

---

## Support

- **Documentation**: See `GRAPH_COMMENTS_IMPLEMENTATION.md`
- **Sui Docs**: https://docs.sui.io
- **Walrus Docs**: https://docs.walrus.site
- **Issues**: Check browser console and backend logs

---

## Success Metrics

Your deployment is successful when:

✅ Markets load and display
✅ Trading executes without errors
✅ Graph opens in new tab
✅ Comments post and appear within 10s
✅ Upvotes register immediately
✅ Premium comments encrypt/decrypt
✅ Purchases grant access
✅ Events index automatically
✅ Real-time updates work

---

**Congratulations! Your Aletheia prediction market is now live! 🎉**

For advanced features, monetization strategies, and scaling tips, see the full documentation.
