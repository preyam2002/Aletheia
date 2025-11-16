# Nautilus ZK Privacy Integration Plan

## Overview

Integrate Nautilus ZK-SNARK technology to add privacy-preserving features to Aletheia prediction markets, enabling:
1. **Private Trading** - Hide position sizes using ZK proofs
2. **Anonymous Evidence Submission** - Prove evidence existence without revealing identity
3. **Verifiable AI Computation** - Prove oracle ran GPT-4 correctly without revealing prompts

---

## Feature 1: Private Trading with ZK Proofs

### Problem
Current LMSR markets expose all trading activity publicly:
- Everyone sees who bought YES/NO shares
- Position sizes are visible on-chain
- Whales can be tracked and frontrun

### Solution: ZK-Private Positions
Use Nautilus to generate zero-knowledge proofs that allow users to:
- **Prove they own shares** without revealing quantity
- **Trade anonymously** while preventing double-spending
- **Claim winnings** without linking to trading activity

### Implementation

#### Smart Contract Changes
```move
// contracts/sources/zk_private_lmsr.move
module aletheia::zk_private_lmsr;

use sui::zklogin;  // Sui's ZK primitive
use nautilus::zksnark; // Nautilus ZK library

/// Private position proof
public struct PrivatePositionProof has copy, drop {
    proof: vector<u8>, // ZK-SNARK proof
    nullifier: vector<u8>, // Prevents double-spending
    commitment: vector<u8>, // Pedersen commitment to shares
}

/// Trade with ZK proof (hides amount)
public entry fun private_trade_yes(
    market: &mut LMSRMarket,
    proof: PrivatePositionProof,
    payment: Coin<SUI>,
    ctx: &mut TxContext,
) {
    // Verify ZK proof
    assert!(zksnark::verify_proof(
        proof.proof,
        get_verifying_key(),
        get_public_inputs(proof.commitment, ctx.sender())
    ), EInvalidProof);

    // Check nullifier not used
    assert!(!is_nullifier_used(market, proof.nullifier), EDuplicateNullifier);

    // Process trade (amount hidden in commitment)
    // ...
}
```

#### Client-Side Proof Generation
```typescript
// frontend/src/lib/zkPrivacy.ts
import { NautilusClient } from '@nautilus/sdk';

export async function generatePrivateTradeProof(
  shares: number,
  marketId: string,
  userAddress: string
): Promise<PrivatePositionProof> {
  const nautilus = new NautilusClient();

  // Circuit: proves knowledge of shares without revealing amount
  const circuit = {
    template: 'private_trade',
    inputs: {
      shares: shares,  // Private input
      marketId: marketId,  // Public input
      userAddress: userAddress,  // Public input
    }
  };

  // Generate proof using Nautilus
  const proof = await nautilus.generateProof(circuit);

  return {
    proof: proof.proof,
    nullifier: proof.nullifier,
    commitment: proof.commitment,
  };
}
```

#### Benefits
- **Privacy:** Position sizes hidden from competitors
- **No frontrunning:** Whales can trade without revealing intent
- **Verifiable:** ZK proofs ensure no cheating (can't claim shares you don't own)

---

## Feature 2: Anonymous Evidence Submission

### Problem
When submitting evidence to markets, the submitter's address is public:
- Whistleblowers can be identified
- Journalists risk exposure
- Sources can be tracked

### Solution: ZK Anonymous Evidence
Use Nautilus to prove you have evidence without revealing who you are:

```typescript
// Prove: "I have evidence that satisfies criteria X"
// Without revealing: who I am, what the evidence is

const anonProof = await nautilus.prove({
  statement: "I possess evidence with hash H that proves claim C",
  privateInputs: {
    evidenceContent: actualEvidence,
    submitterIdentity: myAddress,
  },
  publicInputs: {
    evidenceHash: sha256(actualEvidence),
    claimId: marketId,
  }
});

// Submit proof on-chain (address not linked to evidence)
await submitAnonymousEvidence(marketId, anonProof);
```

### Use Cases
1. **Whistleblower Protection:** Submit corporate fraud evidence anonymously
2. **Journalist Sources:** Verify information exists without exposing source
3. **Competitive Intelligence:** Prove market knowledge without revealing identity

---

## Feature 3: Verifiable AI Oracle Computation

### Problem
Current oracle is trusted black box:
- Users can't verify GPT-4 was actually used
- No proof that evidence was analyzed correctly
- Oracle could lie about AI output

### Solution: zkML (Zero-Knowledge Machine Learning)
Generate ZK proofs that GPT-4 ran correctly:

```typescript
// Oracle generates proof of correct AI execution
const verifiableResolution = await nautilus.proveAIExecution({
  model: 'gpt-4-turbo',
  input: {
    claim: marketClaim,
    evidence: evidenceData,
  },
  output: {
    outcome: true,
    confidence: 0.95,
    reasoning: "...",
  },
  proof: zkmlProof,  // Proves GPT-4 was executed correctly
});

// On-chain verification (anyone can verify)
public fun resolve_with_zkml_proof(
    market: &mut LMSRMarket,
    outcome: bool,
    zkml_proof: vector<u8>,
    ctx: &mut TxContext,
) {
    // Verify proof that AI was executed correctly
    assert!(nautilus::verify_zkml(
        zkml_proof,
        gpt4_verification_key,
        market.evidence_hash
    ), EInvalidAIProof);

    // Resolve market with cryptographic guarantee
    resolve_market_internal(market, outcome, ctx);
}
```

### Benefits
- **Trustless AI:** Don't trust oracle, verify the proof
- **Transparency:** Anyone can verify AI executed correctly
- **Accountability:** Oracle can't fake results

---

## Implementation Roadmap

### Phase 1: Research & Setup (1 week)
- [ ] Study Nautilus SDK documentation
- [ ] Set up Nautilus development environment
- [ ] Create test circuits for private trading
- [ ] Benchmark proof generation times

### Phase 2: Private Trading (2 weeks)
- [ ] Implement private position smart contracts
- [ ] Build proof generation in frontend
- [ ] Add nullifier tracking to prevent double-spend
- [ ] Test with small markets

### Phase 3: Anonymous Evidence (1 week)
- [ ] Design anonymous evidence submission flow
- [ ] Implement ZK proof verification for evidence
- [ ] Build UI for anonymous submissions
- [ ] Test with whistleblower scenarios

### Phase 4: zkML Oracle (3 weeks)
- [ ] Integrate zkML library for GPT-4
- [ ] Generate proofs in oracle service
- [ ] Modify smart contracts for proof verification
- [ ] Benchmark performance impact

### Phase 5: Production Deployment (1 week)
- [ ] Security audit of ZK circuits
- [ ] Optimize proof generation (use proving service)
- [ ] Deploy to mainnet
- [ ] Documentation and tutorials

---

## Technical Considerations

### Proof Generation Performance
- **Client-side:** ~5-30 seconds (acceptable for trading)
- **Server-side (oracle):** ~10-60 seconds (for zkML)
- **Optimization:** Use Nautilus proving service for heavy circuits

### Gas Costs
- **Proof verification:** ~200-500K gas (expensive but worthwhile)
- **Trade-off:** Privacy vs cost
- **Solution:** Batch multiple trades into single proof

### Security
- **Trusted Setup:** Use Nautilus's trusted setup ceremony
- **Circuit Audits:** Must audit all ZK circuits for soundness
- **Nullifier Management:** Prevent double-spending attacks

---

## Alternative: Simplified ZK Privacy

If full Nautilus integration is too complex, start with simpler ZK features:

### Option A: ZK Nullifiers Only
Just use nullifiers for privacy (without full ZK-SNARKs):
```typescript
// Hash-based privacy (lighter weight)
const nullifier = sha256(secret + marketId + action);
```

### Option B: zkLogin Integration
Use Sui's built-in zkLogin for anonymous trading:
```move
// Trade using zkLogin proof instead of address
public fun zklogin_trade(
    market: &mut LMSRMarket,
    zklogin_proof: ZkLoginProof,
    payment: Coin<SUI>,
) {
    // Verify zkLogin proof
    zklogin::verify_proof(&zklogin_proof);

    // Trade anonymously
    // ...
}
```

---

## Resources

- **Nautilus Docs:** https://docs.nautilus.xyz
- **Sui zkLogin:** https://docs.sui.io/concepts/cryptography/zklogin
- **zkML Papers:** https://eprint.iacr.org/2021/673
- **ZK-SNARK Tutorial:** https://z.cash/technology/zksnarks/

---

## Expected Impact

### For Users
- ✅ Trade large positions without revealing size
- ✅ Submit sensitive evidence anonymously
- ✅ Verify oracle computations cryptographically

### For Aletheia
- ✅ **Unique differentiator** - Only prediction market with ZK privacy
- ✅ **Institutional adoption** - Hedge funds/corporations can trade privately
- ✅ **Hackathon win** - Cutting-edge use of Nautilus technology

---

## Status

**Current:** Documentation and research phase
**Next Steps:** Set up Nautilus SDK and create proof-of-concept circuit
**Timeline:** 4-6 weeks for full integration

---

*Note: This is an advanced feature requiring significant development time. Recommend implementing after Features 1, 2, 4, and 5 are production-ready.*
