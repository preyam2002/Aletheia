import { test, expect } from '@playwright/test';

test.describe('Responsive Design', () => {
  test('should be responsive on mobile - homepage', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 }); // iPhone SE
    await page.goto('/');

    // Check that page loads and is viewable
    await expect(page.locator('body')).toBeVisible();

    // Navigation should be accessible (might be hamburger menu)
    const nav = page.locator('nav').or(
      page.getByRole('button', { name: /menu/i })
    );

    await expect(nav.first()).toBeVisible();
  });

  test('should be responsive on tablet - markets', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 }); // iPad
    await page.goto('/lmsr');

    // Check that page loads properly
    await expect(page.locator('main').first()).toBeVisible();
  });

  test('should be responsive on mobile - portfolio', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 }); // iPhone 12
    await page.goto('/portfolio-tracker');

    // Portfolio should be viewable
    await expect(page.locator('main').first()).toBeVisible();
  });

  test('should be responsive on mobile - analytics', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/analytics');

    // Analytics should be viewable
    await expect(page.locator('main').first()).toBeVisible();

    // Charts should adapt to mobile
    const chart = page.locator('canvas').or(page.locator('svg'));
    await page.waitForTimeout(1000);

    if (await chart.count() > 0) {
      const chartElement = chart.first();
      const box = await chartElement.boundingBox();

      if (box) {
        // Chart should fit within mobile viewport
        expect(box.width).toBeLessThanOrEqual(375);
      }
    }
  });
});
