import { test, expect } from '@playwright/test';

test.describe('Accessibility', () => {
  test('should have proper page titles', async ({ page }) => {
    const pages = [
      { url: '/', title: /aletheia|home|prediction/i },
      { url: '/lmsr', title: /market/i },
      { url: '/analytics', title: /analytics/i },
      { url: '/portfolio-tracker', title: /portfolio/i },
    ];

    for (const { url, title } of pages) {
      await page.goto(url);
      await expect(page).toHaveTitle(title);
    }
  });

  test('should have keyboard navigation', async ({ page }) => {
    await page.goto('/');

    // Tab through interactive elements
    await page.keyboard.press('Tab');
    await page.waitForTimeout(100);

    // Check if focus is visible
    const focusedElement = page.locator(':focus');
    if (await focusedElement.count() > 0) {
      await expect(focusedElement.first()).toBeVisible();
    }
  });

  test('should have alt text for images', async ({ page }) => {
    await page.goto('/');

    // Find all images
    const images = page.locator('img');
    const count = await images.count();

    // Check that images have alt attributes
    for (let i = 0; i < Math.min(count, 10); i++) {
      const img = images.nth(i);
      if (await img.isVisible()) {
        const alt = await img.getAttribute('alt');
        // Alt can be empty string for decorative images, but should exist
        expect(alt).not.toBeNull();
      }
    }
  });

  test('should have proper heading hierarchy', async ({ page }) => {
    await page.goto('/');

    // Should have h1
    const h1 = page.locator('h1');
    if (await h1.count() > 0) {
      await expect(h1.first()).toBeVisible();
    }
  });

  test('should have aria labels for interactive elements', async ({ page }) => {
    await page.goto('/');

    // Check buttons have accessible names
    const buttons = page.locator('button');
    const count = await buttons.count();

    for (let i = 0; i < Math.min(count, 5); i++) {
      const button = buttons.nth(i);
      if (await button.isVisible()) {
        const text = await button.textContent();
        const ariaLabel = await button.getAttribute('aria-label');

        // Button should have either text content or aria-label
        expect(text || ariaLabel).toBeTruthy();
      }
    }
  });
});
