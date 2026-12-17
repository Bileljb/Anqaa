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

async function answer(page: Page) {
  const input = page.getByRole('textbox');
  await expect(input).toBeVisible();
  const prompt = await page.locator('h1').innerText();
  const text = ANSWERS.find(([k]) => prompt.includes(k))?.[1];
  expect(text, `no seeded answer for «${prompt}»`).toBeTruthy();
  await page.waitForTimeout(500);
  await input.fill(text!);
  await page.getByRole('button', { name: 'أرسل' }).click();
}

test('two friends play a party round from an invite link', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();

  await host.goto('/party');
  await host.locator('#nickname').fill('سارة');
  await host.getByRole('button', { name: '2', exact: true }).click();
  await host.getByRole('button', { name: 'أنشئ غرفة' }).click();
  await host.waitForURL(/\/party\/[A-Z0-9]{6}$/, { waitUntil: 'commit' });
  const code = host.url().split('/').pop()!;
  await expect(host.getByText(code)).toBeVisible();

  // The invite link works in lower case too; the guest is asked for a nickname.
  await guest.goto(`/party/${code.toLowerCase()}`);
  await guest.locator('#nick').fill('علي');
  await guest.getByRole('button', { name: 'ادخل' }).click();
  await expect(guest.getByText('بانتظار أن يبدأ المضيف')).toBeVisible();
  await expect(host.getByText('علي')).toBeVisible();

  await host.getByRole('button', { name: 'ابدأ', exact: true }).click();
  await answer(host);
  await expect(host.getByText(/وصل جوابك/)).toBeVisible();
  await answer(guest);

  for (const page of [host, guest]) {
    await expect(page.getByText('أجوبة الجولة')).toBeVisible();
    await expect(page.getByText('سارة').first()).toBeVisible();
    await expect(page.getByText('علي').first()).toBeVisible();
  }
});

test('a full room refuses a third player', async ({ browser }) => {
  const pages = await Promise.all(
    [0, 1, 2].map(async () => (await browser.newContext()).newPage()),
  );
  const [host, guest, late] = pages as [Page, Page, Page];
  await host.goto('/party');
  await host.locator('#nickname').fill('سارة');
  await host.getByRole('button', { name: '2', exact: true }).click();
  await host.getByRole('button', { name: 'أنشئ غرفة' }).click();
  await host.waitForURL(/\/party\/[A-Z0-9]{6}$/, { waitUntil: 'commit' });
  const code = host.url().split('/').pop()!;
  for (const [page, name] of [
    [guest, 'علي'],
    [late, 'ليلى'],
  ] as const) {
    await page.goto(`/party/${code}`);
    await page.locator('#nick').fill(name);
    await page.getByRole('button', { name: 'ادخل' }).click();
  }
  await expect(late.getByText('الغرفة ممتلئة.')).toBeVisible();
});
