import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('fresh encryption refuses modular wrap instead of calling it approximation', async ({ page }) => {
  await page.goto('.');
  const input = page.locator('#e1-value');
  const output = page.locator('[data-e1-out]');
  await input.fill('3.14');
  await page.locator('[data-e1-run]').click();
  const back = Number(await output.locator('.e1-chip.out').innerText());
  expect(Math.abs(back - 3.14)).toBeLessThan(0.02);

  await input.fill(String(2 ** 42));
  await page.locator('[data-e1-run]').click();
  await expect(output).toContainText('avoid modular wrap');
  await expect(output.locator('.e1-chip')).toHaveCount(0);

  await page.locator('#mul-a').fill(`${2 ** 42}, ${2 ** 42}`);
  await page.locator('[data-e3-enc]').click();
  await expect(page.locator('#mul-a')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('[data-e3-status]')).not.toHaveText('Fresh ciphertext');
  await expect(page.locator('.pipeline')).toContainText('divides and rounds the ciphertext coefficients');
});

test('closed and keyboard-open tooltips fit at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto('.');
  await page.evaluate(() => document.fonts.ready);
  const pageFits = () => page.evaluate(() => document.documentElement.scrollWidth);
  const term = page.locator('.tooltip-term').first();
  await expect.poll(pageFits).toBe(320);
  await expect.poll(() => term.evaluate(node => getComputedStyle(node, '::after').content)).toBe('none');
  await term.focus();
  await expect(term).toBeFocused();
  await expect.poll(() => term.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const tip = getComputedStyle(node, '::after');
    const number = (part: string) => Number.parseFloat(part) || 0;
    const width = [tip.width, tip.paddingLeft, tip.paddingRight, tip.borderLeftWidth, tip.borderRightWidth]
      .map(number).reduce((sum, value) => sum + value, 0);
    const left = box.x + box.width / 2 + number(tip.translate) - width / 2;
    return tip.content !== 'none' && left >= 7 && left + width <= 313;
  })).toBe(true);
  await expect.poll(pageFits).toBe(320);

  const scan = await new AxeBuilder({ page }).include('[data-e1-out]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(scan.violations).toEqual([]);
});
