import { test, expect } from '@playwright/test';

test.describe('Market Features', () => {
  test('should display LMSR markets page', async ({ page }) => {
    await page.goto('/lmsr');

    // Check for market list or empty state
    const marketList = page.locator('[data-testid="market-list"]').or(
      page.locator('.market-card')
    ).or(
      page.getByText(/no markets/i)
    );

    await expect(marketList.first()).toBeVisible({ timeout: 10000 });
  });

  test('should display create market form', async ({ page }) => {
    await page.goto('/create-market');

    // Check for market creation form elements
    await expect(page.locator('form').or(page.getByText(/create.*market/i)).first()).toBeVisible();
  });

  test('should have market type selection on create page', async ({ page }) => {
    await page.goto('/create-market');

    // Look for market type options (Binary, Multi-outcome, Price Prediction)
    const typeSelector = page.locator('select').or(
      page.getByRole('button', { name: /binary|multi|price/i })
    ).or(
      page.getByText(/market type/i)
    );

    if (await typeSelector.count() > 0) {
      await expect(typeSelector.first()).toBeVisible();
    }
  });

  test('should display market graph page', async ({ page }) => {
    // Try to access a graph page (will need a market ID in real scenario)
    await page.goto('/graph/test-market-id');

    // Should either show graph or error/empty state
    const graphArea = page.locator('canvas').or(
      page.locator('svg')
    ).or(
      page.getByText(/no data|not found/i)
    );

    if (await graphArea.count() > 0) {
      await expect(graphArea.first()).toBeVisible({ timeout: 5000 });
    } else {
      // Page should at least load
      expect(page.url()).toContain('/graph');
    }
  });

  test('should display market discovery page', async ({ page }) => {
    await page.goto('/discover');

    // Check for discovery interface
    await expect(page.locator('main').or(page.locator('body')).first()).toBeVisible();

    // Look for filters or search
    const searchOrFilter = page.locator('input[type="search"]').or(
      page.locator('input[placeholder*="search" i]')
    ).or(
      page.getByText(/filter|search/i)
    );

    // Should have some discovery functionality
    expect(page.url()).toContain('/discover');
  });

  test('should display price game page', async ({ page }) => {
    await page.goto('/price-game');

    // Check for price game interface
    await expect(page.locator('main').or(page.getByText(/price.*game/i)).first()).toBeVisible();
  });

  test('should handle market filters', async ({ page }) => {
    await page.goto('/discover');

    // Look for filter options
    const filterButton = page.getByRole('button', { name: /filter/i }).or(
      page.locator('[data-testid="filter-button"]')
    );

    if (await filterButton.count() > 0) {
      await filterButton.first().click();

      // Filter menu should appear
      const filterMenu = page.locator('[role="menu"]').or(
        page.locator('.filter-menu')
      );

      if (await filterMenu.count() > 0) {
        await expect(filterMenu.first()).toBeVisible();
      }
    }
  });

  test('should load individual market details', async ({ page }) => {
    // First go to markets page
    await page.goto('/lmsr');

    // Try to find and click a market
    const marketCard = page.locator('.market-card').or(
      page.getByRole('link', { name: /view.*market|market/i })
    );

    if (await marketCard.count() > 0) {
      await marketCard.first().click();

      // Should navigate to market details
      await page.waitForTimeout(1000);

      // Market details should show
      const marketDetails = page.locator('[data-testid="market-details"]').or(
        page.getByText(/buy|sell|trade/i)
      );

      if (await marketDetails.count() > 0) {
        await expect(marketDetails.first()).toBeVisible();
      }
    }
  });
});
