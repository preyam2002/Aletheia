# 🚀 Aletheia Production Deployment Checklist

Use this checklist to ensure a smooth production deployment.

---

## Pre-Deployment

### Smart Contracts
- [ ] All contracts compile without errors
- [ ] Smart contracts tested on testnet
- [ ] Gas budgets optimized
- [ ] Contract addresses documented
- [ ] CommentRegistry ID saved
- [ ] Events properly emitted
- [ ] Access control verified
- [ ] No security vulnerabilities

### Frontend
- [ ] Build succeeds (`npm run build`)
- [ ] No TypeScript errors
- [ ] Environment variables configured
- [ ] API URLs point to production
- [ ] Error boundaries in place
- [ ] Loading states implemented
- [ ] Mobile responsive verified
- [ ] SEO meta tags added
- [ ] Analytics integrated (optional)
- [ ] Content Security Policy configured

### Backend
- [ ] Build succeeds (`npm run build`)
- [ ] All tests passing
- [ ] Database migrations ready
- [ ] MongoDB indexes created
- [ ] Environment variables configured
- [ ] Rate limiting enabled
- [ ] CORS properly configured
- [ ] Error logging in place
- [ ] Health check endpoint works
- [ ] API documentation updated

### Infrastructure
- [ ] MongoDB cluster configured
- [ ] Backup strategy in place
- [ ] SSL certificates ready
- [ ] Domain names configured
- [ ] CDN setup (if needed)
- [ ] Load balancer configured (if needed)
- [ ] Monitoring tools ready
- [ ] Alerting configured

---

## Deployment Steps

### 1. Smart Contracts

```bash
# Switch to mainnet
sui client switch --env mainnet

# Deploy contracts with increased gas budget
sui client publish --gas-budget 500000000

# Save output
# - Package ID
# - CommentRegistry Object ID
# - Market Registry Object ID

# Verify deployment
sui client object <PACKAGE_ID>
```

**Save these IDs in a secure location!**

### 2. Database Setup

```bash
# Connect to MongoDB
mongo <production-connection-string>

# Create database
use aletheia

# Create indexes
db.markets.createIndex({ "marketId": 1 })
db.comments.createIndex({ "marketId": 1, "timestamp": -1 })
db.comments.createIndex({ "commentId": 1 })
db.trades.createIndex({ "marketId": 1, "timestamp": -1 })
db.users.createIndex({ "address": 1 })

# Verify indexes
db.markets.getIndexes()
db.comments.getIndexes()
```

### 3. Backend Deployment

#### Node.js Server

```bash
# On production server
cd backend
npm ci --only=production
npm run build
pm2 start dist/index.js --name aletheia-backend
pm2 save
pm2 startup
```

### 4. Frontend Deployment

#### Option A: Vercel

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
cd frontend
vercel --prod

# Set environment variables in Vercel dashboard
```

#### Option B: Self-hosted

```bash
# Build and start
cd frontend
npm ci --only=production
npm run build
npm start

# Verify
curl https://yourdomain.com
```

#### Option C: Static Export

```bash
cd frontend
npm run build
# Upload out/ directory to CDN/hosting
```

---

## Post-Deployment Verification

### Functional Tests
- [ ] Homepage loads correctly
- [ ] Wallet connection works
- [ ] Create market transaction succeeds
- [ ] Trade execution works
- [ ] Graph page opens and displays data
- [ ] Comments post successfully
- [ ] Upvoting registers
- [ ] Premium comments encrypt properly
- [ ] Purchase flow completes
- [ ] Real-time updates work
- [ ] Mobile experience smooth

### Performance Tests
- [ ] Page load time < 3 seconds
- [ ] API response time < 200ms
- [ ] Event indexing < 10 seconds
- [ ] Database queries optimized
- [ ] No memory leaks
- [ ] Frontend bundle size acceptable
- [ ] Images optimized

### Security Tests
- [ ] HTTPS enforced everywhere
- [ ] API rate limiting works
- [ ] Input validation working
- [ ] SQL injection prevented
- [ ] XSS protection active
- [ ] CORS configured correctly
- [ ] Secrets not exposed in frontend
- [ ] Smart contracts audited

### Monitoring
- [ ] Application logging active
- [ ] Error tracking configured
- [ ] Performance monitoring setup
- [ ] Uptime monitoring enabled
- [ ] Alert notifications working
- [ ] Database metrics tracked
- [ ] Smart contract events monitored

---

## Configuration

### Environment Variables

**Backend (.env)**
```env
NODE_ENV=production
MONGODB_URI=<production-mongodb-uri>
SUI_RPC_URL=https://fullnode.mainnet.sui.io:443
PACKAGE_ID=<mainnet-package-id>
PORT=4001
POLLING_INTERVAL_MS=5000
ORACLE_ADDRESS=<production-oracle-address>
LOG_LEVEL=info
```

**Frontend (.env.production)**
```env
NEXT_PUBLIC_API_URL=https://api.yourdomain.com
NEXT_PUBLIC_PACKAGE_ID=<mainnet-package-id>
NEXT_PUBLIC_COMMENT_REGISTRY_ID=<comment-registry-id>
NEXT_PUBLIC_SUI_RPC_URL=https://fullnode.mainnet.sui.io:443
NEXT_PUBLIC_WALRUS_PUBLISHER=https://publisher.walrus-mainnet.walrus.space
NEXT_PUBLIC_WALRUS_AGGREGATOR=https://aggregator.walrus-mainnet.walrus.space
NEXT_PUBLIC_ORACLE_ADDRESS=<production-oracle-address>
```

### DNS Configuration

```
A     @           -> <server-ip>
A     www         -> <server-ip>
A     api         -> <server-ip>
CNAME _vercel    -> cname.vercel-dns.com (if using Vercel)
```

### SSL Certificates

```bash
# Using Let's Encrypt
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com -d api.yourdomain.com

# Verify
curl https://yourdomain.com
curl https://api.yourdomain.com/health
```

---

## Monitoring Setup

### Application Monitoring

**Recommended Tools:**
- **Sentry** - Error tracking
- **Datadog** - Performance monitoring
- **Uptime Robot** - Uptime monitoring
- **LogRocket** - Session replay (frontend)
- **PM2** - Process management (backend)

### Database Monitoring

```javascript
// MongoDB Atlas - Enable monitoring
// - Query Performance
// - Index Usage
// - Connection Pool
// - Disk Usage
```

### Smart Contract Monitoring

```javascript
// Monitor events via Sui RPC
// - Track transaction volume
// - Monitor gas usage
// - Alert on failed transactions
// - Track market creation rate
```

---

## Backup Strategy

### Database Backups

```bash
# Daily automated backups
0 2 * * * mongodump --uri="<connection-string>" --out="/backups/$(date +\%Y\%m\%d)"

# Test restore monthly
mongorestore --uri="<connection-string>" /backups/<date>
```

### Code Backups
- [ ] GitHub repository private
- [ ] Tags for each release
- [ ] Deployment scripts versioned
- [ ] Environment configs backed up (securely)

---

## Rollback Plan

### If Deployment Fails:

1. **Revert Frontend**
   ```bash
   vercel rollback --prod
   # or for self-hosted
   cd frontend
   git checkout <previous-commit>
   npm run build
   pm2 restart aletheia-frontend
   ```

2. **Revert Backend**
   ```bash
   pm2 stop aletheia-backend
   git checkout <previous-commit>
   npm run build
   pm2 restart aletheia-backend
   ```

3. **Database Rollback**
   ```bash
   mongorestore --uri="<connection-string>" /backups/<previous-date>
   ```

4. **Smart Contracts**
   - Cannot rollback deployed contracts
   - Deploy new version if critical issues found
   - Update PACKAGE_ID in all services

---

## Scaling Considerations

### When Traffic Increases:

**Backend Scaling:**
- Add more backend instances
- Use load balancer (Nginx/HAProxy)
- Consider Redis for caching
- Implement queue system for heavy tasks

**Database Scaling:**
- Upgrade MongoDB cluster
- Add read replicas
- Implement sharding (if needed)
- Optimize indexes

**Frontend Scaling:**
- Use CDN for static assets
- Implement service worker for caching
- Consider edge functions
- Optimize bundle splitting

---

## Emergency Contacts

```
Team Lead:         <phone/email>
DevOps:           <phone/email>
Database Admin:   <phone/email>
Smart Contract:   <phone/email>

Sui Support:      support@mystenlabs.com
Hosting Provider: <support-contact>
DNS Provider:     <support-contact>
```

---

## Maintenance Windows

**Recommended Schedule:**
- **Database maintenance**: Sundays 2-4 AM UTC
- **Backend updates**: Wednesdays 2-3 AM UTC
- **Frontend deploys**: Anytime (zero downtime)
- **Smart contract upgrades**: Coordinate with users

---

## Success Metrics

Track these KPIs post-deployment:

- **Uptime**: Target 99.9%
- **Response Time**: < 200ms average
- **Error Rate**: < 0.1%
- **Daily Active Users**: Track growth
- **Total Value Locked**: Monitor SUI in contracts
- **Comment Activity**: Posts per day
- **Premium Content Sales**: Revenue tracking
- **User Retention**: 7-day and 30-day

---

## Final Checklist

Before announcing launch:

- [ ] All systems operational
- [ ] Monitoring active
- [ ] Backups configured
- [ ] Support channels ready
- [ ] Documentation updated
- [ ] Social media prepared
- [ ] Blog post written
- [ ] Email list notified
- [ ] Discord/Telegram active
- [ ] Emergency procedures documented

---

## 🎉 Launch Day

1. **Announce launch** on social media
2. **Monitor closely** for first 24 hours
3. **Respond quickly** to user feedback
4. **Track metrics** in real-time
5. **Be ready** for rapid fixes
6. **Celebrate!** 🚀

---

**Good luck with your production deployment!**

For issues, refer to:
- DEPLOYMENT_GUIDE.md
- GRAPH_COMMENTS_IMPLEMENTATION.md
- Backend logs
- Sentry errors
- Sui Explorer

---

© 2024 Aletheia. All rights reserved.
