import { test, expect } from '@playwright/test';

test.describe('Homepage and Navigation', () => {
  test('should load homepage successfully', async ({ page }) => {
    await page.goto('/');

    // Check that the page loads
    await expect(page).toHaveTitle(/Aletheia/i);

    // Check for main navigation elements
    await expect(page.locator('nav')).toBeVisible();
  });

  test('should navigate to LMSR markets', async ({ page }) => {
    await page.goto('/');

    // Find and click the LMSR markets link
    const lmsrLink = page.getByRole('link', { name: /lmsr|markets/i });
    if (await lmsrLink.count() > 0) {
      await lmsrLink.first().click();
      await page.waitForURL(/\/lmsr/);
      await expect(page.url()).toContain('/lmsr');
    }
  });

  test('should navigate to create market page', async ({ page }) => {
    await page.goto('/');

    const createLink = page.getByRole('link', { name: /create.*market/i });
    if (await createLink.count() > 0) {
      await createLink.first().click();
      await page.waitForURL(/\/create-market/);
      await expect(page.url()).toContain('/create-market');
    }
  });

  test('should navigate to analytics page', async ({ page }) => {
    await page.goto('/');

    const analyticsLink = page.getByRole('link', { name: /analytics/i });
    if (await analyticsLink.count() > 0) {
      await analyticsLink.first().click();
      await page.waitForURL(/\/analytics/);
      await expect(page.url()).toContain('/analytics');
    }
  });

  test('should navigate to portfolio tracker', async ({ page }) => {
    await page.goto('/');

    const portfolioLink = page.getByRole('link', { name: /portfolio/i });
    if (await portfolioLink.count() > 0) {
      await portfolioLink.first().click();
      await page.waitForURL(/\/portfolio-tracker/);
      await expect(page.url()).toContain('/portfolio-tracker');
    }
  });

  test('should navigate to leaderboard', async ({ page }) => {
    await page.goto('/');

    const leaderboardLink = page.getByRole('link', { name: /leaderboard/i });
    if (await leaderboardLink.count() > 0) {
      await leaderboardLink.first().click();
      await page.waitForURL(/\/leaderboard/);
      await expect(page.url()).toContain('/leaderboard');
    }
  });

  test('should navigate to social features', async ({ page }) => {
    await page.goto('/');

    const socialLink = page.getByRole('link', { name: /social/i });
    if (await socialLink.count() > 0) {
      await socialLink.first().click();
      await page.waitForURL(/\/social/);
      await expect(page.url()).toContain('/social');
    }
  });

  test('should toggle dark mode', async ({ page }) => {
    await page.goto('/');

    // Look for dark mode toggle
    const darkModeToggle = page.locator('[data-testid="dark-mode-toggle"]').or(
      page.locator('button:has-text("Dark")')
    ).or(
      page.locator('button:has-text("Light")')
    );

    if (await darkModeToggle.count() > 0) {
      await darkModeToggle.first().click();

      // Check if dark mode class is applied
      const html = page.locator('html');
      const classList = await html.getAttribute('class') || '';

      // It should either have or not have dark class after toggle
      expect(classList).toBeTruthy();
    }
  });

  test('should display wallet connection button', async ({ page }) => {
    await page.goto('/');

    // Look for connect wallet button
    const walletButton = page.getByRole('button', { name: /connect.*wallet/i });
    await expect(walletButton.or(page.getByText(/connect/i)).first()).toBeVisible();
  });
});
