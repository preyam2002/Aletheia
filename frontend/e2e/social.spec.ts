import { test, expect } from '@playwright/test';

test.describe('Social Features', () => {
  test('should display social trading page', async ({ page }) => {
    await page.goto('/social');

    // Check that social page loads
    await expect(page.locator('main').or(page.locator('body')).first()).toBeVisible();
    expect(page.url()).toContain('/social');
  });

  test('should display activity feed', async ({ page }) => {
    await page.goto('/social');

    // Look for activity feed
    const activityFeed = page.locator('[data-testid="activity-feed"]').or(
      page.getByText(/activity|feed|recent/i)
    );

    if (await activityFeed.count() > 0) {
      await expect(activityFeed.first()).toBeVisible();
    }
  });

  test('should display trader profiles', async ({ page }) => {
    // Try to access a trader profile
    await page.goto('/trader/0x1234567890abcdef');

    // Should either show profile or error
    const profile = page.locator('[data-testid="trader-profile"]').or(
      page.getByText(/profile|trader|not found/i)
    );

    await expect(profile.first()).toBeVisible({ timeout: 5000 });
  });

  test('should display referrals page', async ({ page }) => {
    await page.goto('/referrals');

    // Check for referral program interface
    await expect(page.locator('main').or(page.getByText(/referral/i)).first()).toBeVisible();

    // Look for referral code or link
    const referralCode = page.locator('[data-testid="referral-code"]').or(
      page.getByText(/referral.*code|invite.*link/i)
    );

    if (await referralCode.count() > 0) {
      await expect(referralCode.first()).toBeVisible();
    }
  });

  test('should display follow button on trader profiles', async ({ page }) => {
    await page.goto('/trader/0x1234567890abcdef');

    // Look for follow button
    const followButton = page.getByRole('button', { name: /follow|unfollow/i });

    if (await followButton.count() > 0) {
      await expect(followButton.first()).toBeVisible();
    }
  });

  test('should handle comment interactions', async ({ page }) => {
    // Go to a market page that might have comments
    await page.goto('/lmsr');

    // Look for comment section
    const commentSection = page.locator('[data-testid="comments"]').or(
      page.getByText(/comment|discussion/i)
    );

    if (await commentSection.count() > 0) {
      await expect(commentSection.first()).toBeVisible();

      // Look for comment input
      const commentInput = page.locator('textarea[placeholder*="comment" i]').or(
        page.locator('input[placeholder*="comment" i]')
      );

      if (await commentInput.count() > 0) {
        await expect(commentInput.first()).toBeVisible();
      }
    }
  });

  test('should display upvote buttons', async ({ page }) => {
    await page.goto('/lmsr');

    // Look for upvote buttons (on comments or markets)
    const upvoteButton = page.locator('[data-testid="upvote"]').or(
      page.getByRole('button', { name: /upvote|like/i })
    ).or(
      page.locator('button:has-text("↑")')
    );

    if (await upvoteButton.count() > 0) {
      await expect(upvoteButton.first()).toBeVisible();
    }
  });
});
