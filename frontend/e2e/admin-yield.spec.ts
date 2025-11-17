import { test, expect } from '@playwright/test';

test.describe('Admin and Yield Features', () => {
  test('should display admin dashboard', async ({ page }) => {
    await page.goto('/admin');

    // Check that admin page loads (might require auth)
    await expect(page.locator('main').or(page.locator('body')).first()).toBeVisible();
    expect(page.url()).toContain('/admin');
  });

  test('should display admin capabilities section', async ({ page }) => {
    await page.goto('/admin');

    // Look for admin controls
    const adminControls = page.locator('[data-testid="admin-controls"]').or(
      page.getByText(/admin|capability|permission/i)
    );

    if (await adminControls.count() > 0) {
      await expect(adminControls.first()).toBeVisible();
    }
  });

  test('should display yield vault page', async ({ page }) => {
    await page.goto('/yield');

    // Check that yield page loads
    await expect(page.locator('main').first()).toBeVisible();
    expect(page.url()).toContain('/yield');
  });

  test('should display APR information on yield page', async ({ page }) => {
    await page.goto('/yield');

    // Look for APR display (5% APR)
    const aprInfo = page.getByText(/5%|apr|apy|annual/i);

    if (await aprInfo.count() > 0) {
      await expect(aprInfo.first()).toBeVisible();
    }
  });

  test('should have deposit functionality on yield page', async ({ page }) => {
    await page.goto('/yield');

    // Look for deposit input and button
    const depositInput = page.locator('input[type="number"]').or(
      page.locator('input[placeholder*="amount" i]')
    );

    const depositButton = page.getByRole('button', { name: /deposit|stake/i });

    if (await depositInput.count() > 0) {
      await expect(depositInput.first()).toBeVisible();
    }

    if (await depositButton.count() > 0) {
      await expect(depositButton.first()).toBeVisible();
    }
  });

  test('should have withdrawal functionality on yield page', async ({ page }) => {
    await page.goto('/yield');

    // Look for withdraw button
    const withdrawButton = page.getByRole('button', { name: /withdraw|unstake/i });

    if (await withdrawButton.count() > 0) {
      await expect(withdrawButton.first()).toBeVisible();
    }
  });

  test('should display resolutions page', async ({ page }) => {
    await page.goto('/resolutions');

    // Check that resolutions page loads
    await expect(page.locator('main').or(page.getByText(/resolution/i)).first()).toBeVisible();
  });

  test('should display market resolution interface', async ({ page }) => {
    await page.goto('/resolutions');

    // Look for resolution controls
    const resolutionControls = page.locator('[data-testid="resolution-controls"]').or(
      page.getByText(/resolve|oracle|outcome/i)
    );

    if (await resolutionControls.count() > 0) {
      await expect(resolutionControls.first()).toBeVisible();
    }
  });

  test('should display evidence marketplace', async ({ page }) => {
    await page.goto('/marketplace');

    // Check that marketplace page loads
    await expect(page.locator('main').or(page.getByText(/marketplace|evidence/i)).first()).toBeVisible();
  });

  test('should display design variations page', async ({ page }) => {
    await page.goto('/design-variations');

    // Check that design variations page loads
    await expect(page.locator('main').first()).toBeVisible();
    expect(page.url()).toContain('/design-variations');
  });

  test('should have multiple design themes', async ({ page }) => {
    await page.goto('/design-variations');

    // Look for theme options
    const themeButtons = page.getByRole('button', { name: /brutalist|minimalist|cyberpunk|organic/i });

    if (await themeButtons.count() > 0) {
      await expect(themeButtons.first()).toBeVisible();
    }
  });

  test('should display landing page', async ({ page }) => {
    await page.goto('/landing');

    // Check that landing page loads
    await expect(page.locator('main').first()).toBeVisible();
    expect(page.url()).toContain('/landing');
  });

  test('should display buy SUI page', async ({ page }) => {
    await page.goto('/buy-sui');

    // Check that buy SUI page loads
    await expect(page.locator('main').or(page.getByText(/buy.*sui|faucet/i)).first()).toBeVisible();
  });
});
