// เปิด Chromium แยกโปรไฟล์ พร้อมโหลด extension จาก dist_chrome และเปิด CDP ที่พอร์ต 9333
import { chromium } from '@playwright/test';
import { resolve } from 'node:path';

const ext = resolve('dist_chrome');
const ctx = await chromium.launchPersistentContext(resolve('.pw-profile'), {
  headless: false,
  channel: process.env.PW_CHANNEL || undefined,
  viewport: null,
  args: [
    `--disable-extensions-except=${ext}`,
    `--load-extension=${ext}`,
    '--remote-debugging-port=9333',
  ],
});
let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = new URL(sw.url()).host;
const page = ctx.pages()[0] ?? (await ctx.newPage());
await page.goto(`chrome-extension://${id}/src/pages/options/index.html`);
console.log('extension id', id);
ctx.on('close', () => process.exit(0));
