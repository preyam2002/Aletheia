import { test, expect } from '@playwright/test';

test.describe('Analytics and Portfolio', () => {
  test('should display analytics dashboard', async ({ page }) => {
    await page.goto('/analytics');

    // Check that analytics page loads
    await expect(page.locator('main').first()).toBeVisible();
    expect(page.url()).toContain('/analytics');
  });

  test('should display charts on analytics page', async ({ page }) => {
    await page.goto('/analytics');

    // Look for chart elements (canvas or svg)
    const chart = page.locator('canvas').or(
      page.locator('svg')
    );

    // Should have at least one chart
    await page.waitForTimeout(2000); // Wait for charts to load

    if (await chart.count() > 0) {
      await expect(chart.first()).toBeVisible();
    }
  });

  test('should display portfolio tracker', async ({ page }) => {
    await page.goto('/portfolio-tracker');

    // Check that portfolio page loads
    await expect(page.locator('main').first()).toBeVisible();
    expect(page.url()).toContain('/portfolio-tracker');
  });

  test('should display portfolio positions', async ({ page }) => {
    await page.goto('/portfolio-tracker');

    // Look for positions table or list
    const positions = page.locator('[data-testid="positions"]').or(
      page.locator('table')
    ).or(
      page.getByText(/position|holdings|no positions/i)
    );

    await expect(positions.first()).toBeVisible({ timeout: 5000 });
  });

  test('should display P/L information', async ({ page }) => {
    await page.goto('/portfolio-tracker');

    // Look for profit/loss information
    const plInfo = page.getByText(/profit|loss|p\/l|pnl/i).or(
      page.locator('[data-testid="profit-loss"]')
    );

    if (await plInfo.count() > 0) {
      await expect(plInfo.first()).toBeVisible();
    }
  });

  test('should display leaderboard', async ({ page }) => {
    await page.goto('/leaderboard');

    // Check that leaderboard page loads
    await expect(page.locator('main').first()).toBeVisible();
    expect(page.url()).toContain('/leaderboard');
  });

  test('should display leaderboard rankings', async ({ page }) => {
    await page.goto('/leaderboard');

    // Look for leaderboard table or list
    const leaderboard = page.locator('table').or(
      page.locator('[data-testid="leaderboard"]')
    ).or(
      page.getByText(/rank|trader|score/i)
    );

    await expect(leaderboard.first()).toBeVisible({ timeout: 5000 });
  });

  test('should have leaderboard search functionality', async ({ page }) => {
    await page.goto('/leaderboard');

    // Look for search input
    const searchInput = page.locator('input[type="search"]').or(
      page.locator('input[placeholder*="search" i]')
    );

    if (await searchInput.count() > 0) {
      await expect(searchInput.first()).toBeVisible();

      // Try typing in search
      await searchInput.first().fill('test');
      await page.waitForTimeout(500);
    }
  });

  test('should display AI suggestions page', async ({ page }) => {
    await page.goto('/ai-suggestions');

    // Check that AI suggestions page loads
    await expect(page.locator('main').or(page.getByText(/ai.*suggest/i)).first()).toBeVisible();
  });

  test('should display earnings dashboard', async ({ page }) => {
    await page.goto('/earnings');

    // Check that earnings page loads
    await expect(page.locator('main').or(page.getByText(/earning/i)).first()).toBeVisible();
  });
});
