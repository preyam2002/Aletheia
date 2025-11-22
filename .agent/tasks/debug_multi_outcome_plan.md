---
description: Debug and Fix Multi-Outcome Probability Display
status: completed
---

# Objective
Investigate and fix the issue where multi-outcome markets display incorrect probabilities (e.g., "33% in option a and nothing for the other ones"), ensuring robust data fetching, validation, and display.

# Context
The user reported that a multi-outcome market is showing ~33% for the first outcome and 0% (or "nothing") for others. This suggests a data integrity issue or a failure in the fallback logic when the backend returns incomplete or invalid probability distributions.

# Analysis
1.  **Symptom**: One outcome has probability, others have 0.
    *   This implies the `probabilities` array passed to the component might be `[3333]` or `[3333, 0, 0]` (if 3 outcomes).
    *   If it was `[3333]`, the component renders 33.3% for index 0, and 0 for others (due to `probabilities[index] || 0`).
2.  **Recent Changes**: We added validation logic to `fetchOutcomeProbabilities` in `page.tsx` to check if `sum < 9900` or `length !== outcomeCount`.
    *   If this validation works, it *should* have forced a fallback to equal distribution.
    *   The fact that it didn't suggests:
        *   The validation condition wasn't met (unlikely if sum is 33%).
        *   The fallback logic has a bug.
        *   The `market.outcomeCount` is incorrect.
        *   The component is rendering stale data before the fetch/validation completes.

# Plan

## Step 1: Audit and Strengthen Data Fetching Logic in `page.tsx`
- [ ] Review `fetchOutcomeProbabilities` logic.
- [ ] Add detailed logging to trace the raw API response vs. the processed state.
- [ ] Ensure `market.outcomeCount` is correctly derived and available.
- [ ] **Crucial**: Verify that the fallback logic correctly updates the state and that React re-renders.

## Step 2: Verify `MultiOutcomeTradingPanel` Rendering
- [ ] Check how `MultiOutcomeTradingPanel` handles the `probabilities` prop.
- [ ] Ensure it doesn't default to 0 silently without indicating "loading" or "no data".
- [ ] Verify that `userShares` are correctly mapped and displayed.

## Step 3: Backend Data Verification (Indirect)
- [ ] Since we cannot directly debug the backend, we will assume the backend *might* return invalid data and ensure the frontend is 100% resilient to it.
- [ ] We will simulate "bad data" in the frontend to verify the fallback works.

## Step 4: UI Polish
- [ ] Ensure that "0%" probabilities (if legitimate) look distinct from "Loading..." or "Error".
- [ ] Check the "User Position" card to ensure it also reflects the correct probabilities and values.

# Implementation Details
- Modify `frontend/src/app/graph/[marketId]/page.tsx` to improve the validation and fallback mechanism.
- Add a "Loading" state for probabilities specifically if they are critical for the view.
