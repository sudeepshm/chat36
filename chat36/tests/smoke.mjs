import { chromium } from '@playwright/test';

const liveUrl = process.env.LIVE_URL;
if (!liveUrl) {
  console.error('LIVE_URL environment variable is required.');
  process.exit(1);
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(liveUrl, { waitUntil: 'networkidle', timeout: 30_000 });
  const title = page.getByTestId('active-group-title');
  await title.waitFor({ state: 'visible', timeout: 15_000 });
  const text = await title.textContent();
  if (!text || !text.includes('36 Class')) {
    throw new Error(`Expected active group to be 36 Class, got: ${text}`);
  }
  console.log(`Smoke test passed: visitor reached "${text.trim()}" at ${liveUrl}`);
} finally {
  await browser.close();
}
