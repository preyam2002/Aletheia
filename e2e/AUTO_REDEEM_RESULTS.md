# Automatic Fund Recovery Results

## Script Created

Created `auto-redeem-all.ts` - a comprehensive script that automatically:
1. ✅ Finds all LMSR markets by querying `MarketCreated` events
2. ✅ Finds your owned OracleCapability objects (or uses `ORACLE_CAP_ID` from env)
3. ✅ Checks each market's state (resolved, balance, shares)
4. ✅ Automatically resolves markets if needed (if you have oracle capability)
5. ✅ Automatically redeems all winning shares

## Results from First Run

**Date:** 2025-01-26

### Summary
- **Total Markets Found:** 25
- **Oracle Capabilities Found:** 0
- **Markets Successfully Redeemed:** 0
- **Total SUI Recovered:** 0 SUI

### Market Status Breakdown

1. **Already Resolved Markets (4 markets)**
   - All resolved as YES
   - User has 0 winning shares in all of them
   - **Reason:** You didn't purchase YES shares in these markets
   - **Balance Locked:** ~0.0012 SUI total

2. **Markets Needing Resolution (9 markets)**
   - Past resolve time but not resolved
   - **Blocking Issue:** No Oracle Capability found
   - **Balance Locked:** ~0.0027 SUI total
   - **Example:** `0xb6a5e3c60a22a08bc2a2fb50768bfc0e12ebbe62b927c1ff9c1cf96623d94604`

3. **Markets Not Yet Resolvable (3 markets)**
   - Resolve time hasn't passed yet
   - **Balance Locked:** ~0.0003 SUI total

4. **E2E Test Markets (9 markets)**
   - Created during testing
   - Most need Oracle Capability to resolve
   - **Balance Locked:** ~1.805 SUI total

## Key Findings

### 1. No Oracle Capability Found
The script couldn't find any OracleCapability objects owned by your address. This means:
- You cannot automatically resolve unresolved markets
- Markets past their resolve time remain stuck

**Solution Options:**
- Find the OracleCapability object ID from your deployment transaction
- Set `ORACLE_CAP_ID` in `.env` if you know it
- Check deployment logs or use: `sui client objects --address <deployer-address>`

### 2. No Winning Shares
Even in resolved markets, you have 0 winning shares. This means:
- You either didn't purchase shares in these markets
- Or you purchased the losing side (NO when market resolved as YES)

### 3. Total Funds Potentially Recoverable
If you had winning shares and Oracle Capability:
- **Already Resolved Markets:** ~0.0012 SUI (if you had YES shares)
- **Unresolved Markets:** ~0.0027 SUI (if resolved and you had winning shares)
- **E2E Test Markets:** ~1.805 SUI (if resolved and you had winning shares)

**Total Potential:** ~1.809 SUI (if conditions met)

## Next Steps

### To Recover Funds:

1. **Find Oracle Capability:**
   ```bash
   # Check your deployment transaction
   # Or query objects:
   sui client objects --address <your-address> --json | grep OracleCapability
   ```

2. **Set ORACLE_CAP_ID in .env:**
   ```bash
   cd e2e
   echo "ORACLE_CAP_ID=0x..." >> .env
   ```

3. **Re-run the script:**
   ```bash
   npm run auto-redeem-all
   ```

### Important Limitations

⚠️ **Contract Limitation:**
- Market creators **cannot withdraw initial funding** if they didn't purchase shares
- Only funds from **redeemed winning shares** can be recovered
- This is a known limitation of the current contract design

### Market Details

All markets found:
- https://suiscan.xyz/testnet/object/0xf3d7f4b1660beebc4f7cb80ad39ef5609f2c9b79e19a74dd663a47c2c9dae57b
- https://suiscan.xyz/testnet/object/0x6440f7bfe8c74fe0e896efa8bf5101dfb468086aa3a6056034f70dc6deb0cf67
- https://suiscan.xyz/testnet/object/0xd7ce724bd56f10f6fcafc04c9d1506c622e7a773fb2b90a4113d30c4137f3669
- ... (see script output for full list)

## Script Usage

```bash
cd e2e
npm run auto-redeem-all
```

The script will:
- Automatically find all markets
- Check your shares in each
- Resolve markets if you have Oracle Capability
- Redeem winning shares automatically
- Provide a detailed summary

## Recommendations

1. **For Future Markets:**
   - Always purchase shares if you want to recover funds
   - Keep track of Oracle Capability object ID
   - Consider contract upgrade to allow creator withdrawals

2. **For Current Situation:**
   - Find Oracle Capability from deployment
   - Set it in `.env` and re-run script
   - Accept that initial funding in markets where you didn't buy shares is lost

3. **For Testing:**
   - Use smaller amounts for initial funding
   - Keep Oracle Capability accessible
   - Document market IDs and outcomes





