import { expect, test, type Page } from '@playwright/test';

/** A seeded answer per V0 prompt, keyed by a fragment of the prompt text. */
const ANSWERS: [string, string][] = [
  ['مدينة', 'القاهرة'],
  ['أكلة', 'كشري'],
  ['زوجين', 'جوارب'],
  ['هواتف', 'سامسونج'],
  ['مشروب', 'شاي'],
  ['الجيم', 'جمل'],
  ['كرة قدم', 'محمد صلاح'],
];
const RLM = '\u200F';

async function answerAll(page: Page) {
  for (let n = 1; n <= 7; n++) {
    // The tier reveal also has an h1: wait for the next prompt's input first.
    await expect(page.getByRole('textbox')).toBeVisible();
    const prompt = await page.locator('h1').innerText();
    const answer = ANSWERS.find(([k]) => prompt.includes(k))?.[1];
    expect(answer, `no seeded answer for «${prompt}»`).toBeTruthy();
    // Stay above the 400 ms human-cadence floor (§8.7).
    await page.waitForTimeout(500);
    await page.getByRole('textbox').fill(answer!);
    await page.getByRole('button', { name: 'أرسل' }).click();
    const next = page.getByRole('button', { name: n === 7 ? 'النتيجة' : 'حلّق' });
    await expect(next).toBeVisible();
    await next.click();
  }
}

test('home page is Arabic, right-to-left and server-rendered', async ({ page, browser }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.getByRole('link', { name: 'ابدأ تحدي اليوم' })).toBeVisible();
  expect(await page.locator('main').evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');

  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const raw = await noJs.newPage();
  for (const [path, text] of [
    ['/', 'مستويات الأجوبة'],
    ['/how-to-play', 'الأجوبة المقبولة'],
    ['/privacy', 'ما الذي نجمعه'],
  ]) {
    await raw.goto(path!);
    await expect(raw.getByText(text!).first()).toBeVisible();
  }
  await noJs.close();
});

test('a full run reaches the result screen with stats and share text', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/play');
  await answerAll(page);

  await expect(page.getByRole('heading', { name: 'نتيجتك اليوم' })).toBeVisible();
  // The first finisher sees the message, not a curve (it waits for CURVE_MIN_SAMPLE players).
  await expect(page.getByRole('img', { name: /توزيع نتائج/ })).toHaveCount(0);
  await expect(page.getByText('أنت أول من أنهى تحدي اليوم!')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'إحصاءاتك' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText(/^\d\d:\d\d:\d\d$/);

  // WhatsApp first, with the spoiler-free text in the link (§3.4).
  const wa = await page.getByRole('link', { name: 'واتساب' }).getAttribute('href');
  expect(wa).toMatch(/^https:\/\/wa\.me\/\?text=/);
  const shared = decodeURIComponent(wa!.split('text=')[1]!);
  expect(shared.startsWith(`${RLM}عنقاء #`)).toBe(true);
  for (const [, answer] of ANSWERS) expect(shared).not.toContain(answer);
  // Seven common answers: 70 points, 700 m, the clouds zone (§9.1).
  await expect(page.getByText('وصلت إلى السحب')).toBeVisible();
  expect(shared.split('\n')[2]).toBe(`${RLM}السحب · 700م`);

  await page.getByRole('button', { name: 'نسخ' }).click();
  await expect(page.getByText('تم النسخ ✓')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  // Windows' clipboard stores line breaks as \r\n.
  expect(copied.replace(/\r\n/g, '\n')).toBe(shared);

  // Reopening /play shows the same finished run, and home now offers the result.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'نتيجتك اليوم' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'شاهد نتيجتك اليوم' })).toBeVisible();
});

test('Enter while an IME is composing does not submit (§9)', async ({ page }) => {
  await page.goto('/play');
  const input = page.getByRole('textbox');
  await expect(input).toBeVisible();
  const prevented = await input.evaluate((el) => {
    const ev = new KeyboardEvent('keydown', {
      key: 'Enter',
      keyCode: 229,
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  expect(prevented).toBe(true);
});

test('an unknown answer is rejected and the player can retry', async ({ page }) => {
  await page.goto('/play');
  await expect(page.locator('h1')).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByRole('textbox').fill('كلمةمخترعةتماما');
  await page.getByRole('button', { name: 'أرسل' }).click();
  await expect(page.getByText(/غير معروف/)).toBeVisible();
  await expect(page.getByRole('textbox')).toBeEnabled();
});

test.describe('a «هل تقصد…؟» suggestion when time runs out (§8.2)', () => {
  async function suggest(page: Page) {
    await page.goto('/play');
    await expect(page.locator('h1')).toContainText('مدينة');
    await page.waitForTimeout(500);
    // One edit from the alias "cairo" of القاهرة.
    await page.getByRole('textbox').fill('cairp');
    await page.getByRole('button', { name: 'أرسل' }).click();
    await expect(page.getByText(/هل تقصد «القاهرة»/)).toBeVisible();
  }

  test('is taken as the answer when the input is untouched', async ({ page }) => {
    await suggest(page);
    await expect(page.getByText('انتهى الوقت، فاعتمدنا الاقتراح.')).toBeVisible({
      timeout: 40_000,
    });
    await expect(page.getByText('القاهرة', { exact: true })).toBeVisible();
    await expect(page.getByText('حمامة', { exact: true })).toBeVisible();
  });

  test('times out when the player edited the input', async ({ page }) => {
    await suggest(page);
    await page.getByRole('textbox').fill('cairpx');
    await expect(page.getByText('انتهى الوقت', { exact: true })).toBeVisible({
      timeout: 40_000,
    });
    await expect(page.getByText(/فاعتمدنا/)).toHaveCount(0);
  });
});
