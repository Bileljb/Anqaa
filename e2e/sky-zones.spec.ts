import { ZONE_SKY } from '../packages/content/src/theme';
import { expect, test } from '@playwright/test';

/** One altitude in the middle of each zone (no blending there), with its Arabic name. */
const ZONES = [
  ['clouds', 750, 'السحب'],
  ['heights', 2500, 'الأعالي'],
  ['stars', 4500, 'النجوم'],
  ['throne', 6250, 'عرش العنقاء'],
] as const;

const hexToRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

for (const width of [360, 1600]) {
  for (const [id, meters, name] of ZONES) {
    test(`sky zone ${id} at ${width} px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
      // Reduced motion: one static frame, so the check is stable.
      await page.goto(`/sky-preview?m=${meters}&rm=1`);
      await expect(page.getByTestId('sky-preview')).toBeVisible();
      const canvas = page.locator('canvas.sky-canvas');
      await expect(canvas).toBeVisible();
      await page.waitForTimeout(300);

      // The top row of the sky is the zone's top color (median, so a star cannot skew it).
      const top = await canvas.evaluate((c: HTMLCanvasElement) => {
        const row = c.getContext('2d')!.getImageData(0, 0, c.width, 1).data;
        const px = Array.from({ length: c.width }, (_, x) => [
          row[x * 4]!,
          row[x * 4 + 1]!,
          row[x * 4 + 2]!,
        ]);
        px.sort((a, b) => a[0]! + a[1]! + a[2]! - (b[0]! + b[1]! + b[2]!));
        return px[Math.floor(px.length / 2)]!;
      });
      const want = hexToRgb(ZONE_SKY[id].top);
      for (let i = 0; i < 3; i++) expect(Math.abs(top[i]! - want[i]!)).toBeLessThanOrEqual(2);

      // The ruler names the zone and highlights it.
      const label = page.locator('span', { hasText: name }).first();
      await expect(label).toBeVisible();
      await expect(label).toHaveClass(/text-dawn/);

      await page.screenshot({ path: info.outputPath(`${id}-${width}.png`) });
    });
  }
}

test.describe('zone-crossing banner (§9.1)', () => {
  test('shows the zone name briefly without blocking input', async ({ page }) => {
    await page.goto('/sky-preview?m=4500&moment=zone-crossing');
    const banner = page.getByRole('status');
    await expect(banner).toHaveText('دخلت النجوم');
    // Clicks go through it.
    expect(await banner.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    await expect(banner).toHaveText('', { timeout: 3000 });
  });

  test('is skipped with reduced motion', async ({ page }) => {
    await page.goto('/sky-preview?m=4500&moment=zone-crossing&rm=1');
    await expect(page.getByTestId('sky-preview')).toBeVisible();
    await page.waitForTimeout(800);
    await expect(page.getByRole('status')).toHaveText('');
  });
});
