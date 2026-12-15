import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('SquareUp Core Flows', () => {
  test.beforeEach(async ({ page }) => {
    page.on('console', (msg) => {
      if (msg.type() === 'error') throw new Error(`console error: ${msg.text()}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 500) throw new Error(`${res.status()} on ${res.url()}`);
    });
  });

  test('F01-H1 & A11Y-1: landing, dashboard, and create group', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /less awkward math/i })).toBeVisible();
    let a11y = await new AxeBuilder({ page }).analyze();
    expect(a11y.violations).toEqual([]);

    await page.getByRole('link', { name: /open demo workspace/i }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    a11y = await new AxeBuilder({ page }).analyze();
    expect(a11y.violations).toEqual([]);

    await page.getByRole('button', { name: /create new group/i }).click();
    await page.getByLabel('Group name').fill('Weekend Ski');
    await page.getByRole('button', { name: /create group/i }).click();
    await expect(page.getByRole('heading', { name: 'Weekend Ski' })).toBeVisible();
  });

  test('F02-H1 & F04-H1: add expense and settle up in group', async ({ page }) => {
    await page.goto('/groups/g-apt');
    await page.getByRole('button', { name: /add an expense/i }).click();
    await page.getByLabel('Description').fill('Electric Bill');
    await page.getByLabel('Total amount').fill('60.00');
    await page.getByRole('button', { name: /save expense/i }).click();
    await expect(page.getByText('Electric Bill')).toBeVisible();

    await page.getByRole('button', { name: /settle up/i }).click();
    await page.getByLabel('Amount').fill('10.00');
    await page.getByRole('button', { name: /record payment/i }).click();
    await expect(page.getByText(/payment recorded/i)).toBeVisible();
  });
});
