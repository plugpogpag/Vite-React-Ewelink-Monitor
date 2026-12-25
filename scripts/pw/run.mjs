// ต่อเข้า Chromium ที่ launch.mjs เปิดไว้ แล้วรันโค้ดจากไฟล์ที่ส่งมา: node run.mjs step.mjs
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => p.url().includes('/options/')) ?? ctx.pages()[0];
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const step = await import(pathToFileURL(resolve(process.argv[2])).href);
try { await step.default(page, ctx); } finally {
  if (logs.length) console.log('--- console ---\n' + logs.join('\n'));
  await browser.close().catch(() => {}); // ตัด CDP เท่านั้น ไม่ปิดหน้าต่าง
}
