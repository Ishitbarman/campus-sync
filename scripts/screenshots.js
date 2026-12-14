// Drives the running app (npm start) with the installed Google Chrome and saves docs/screens/*.png.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const URL_ = 'http://localhost:4000';
const dir = fileURLToPath(new URL('../docs/screens/', import.meta.url));
fs.mkdirSync(dir, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(e.message));
page.on('request', (r) => { if (!/^(http:\/\/localhost:4000|data:|blob:)/.test(r.url())) problems.push(`external request: ${r.url()}`); });

const shot = async (name) => {
  await page.screenshot({ path: `${dir}${name}.png` });
  console.log(`saved docs/screens/${name}.png`);
};
const upload = async (route, sampleButton) => {
  await page.goto(`${URL_}/#/${route}`);
  await page.getByRole('button', { name: sampleButton }).click();
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await page.locator('.badge.good').waitFor({ timeout: 30000 });
};

await upload('attendance', 'Use sample CSV');
await page.locator('.attendance tbody tr').nth(39).waitFor({ state: 'attached' });
console.log('Q7 summary:', (await page.locator('.summary dl').innerText()).replace(/\n/g, ' '));
await shot('attendance-q7');
const q7 = (await page.locator('.summary a').getAttribute('href'));

await upload('lecture', 'Use sample video');
const video = page.locator('video');
await video.evaluate((v) => new Promise((resolve, reject) => {
  v.addEventListener('seeked', resolve, { once: true });
  v.addEventListener('error', () => reject(new Error('video failed to load')), { once: true });
  if (v.readyState >= 1) v.currentTime = 4;
  else v.addEventListener('loadedmetadata', () => { v.currentTime = 4; }, { once: true });
}));
console.log('Video:', await video.evaluate((v) => `${v.videoWidth}x${v.videoHeight}, ${v.duration.toFixed(1)} s, seeked to ${v.currentTime}`));
console.log('Q8 summary:', (await page.locator('.summary dl').innerText()).replace(/\n/g, ' '));
await page.waitForTimeout(500);
await shot('lecture-q8');

await page.goto(`${URL_}/#/compare`);
await page.getByRole('button', { name: 'Run', exact: true }).click();
await page.locator('.conclusion').waitFor({ timeout: 60000 });
console.log('Compare:', await page.locator('.conclusion').innerText());
await shot('compare');

await page.goto(`${URL_}/${q7}`);
await page.locator('.event-log li').first().waitFor();
await page.getByRole('button', { name: 'Play' }).click();
await page.waitForTimeout(700);
await page.getByRole('button', { name: 'Pause' }).click();
const position = () => page.locator('.player-bar span').innerText();
const paused = await position();
await page.getByRole('button', { name: 'Step ▶' }).click();
console.log(`Replay: paused at ${paused}, after step ${await position()}`);
// Stop just after frames 3 to 6 are resent, so the loss, timeout and resends are all visible.
const rows = await page.locator('.event-log li').allInnerTexts();
const lastResend = rows.map((r) => r.includes('Frame 6 retransmitted')).lastIndexOf(true);
await page.locator('.event-log li').nth(lastResend + 8).click();
await page.waitForTimeout(300);
await page.locator('.sequence-scroll').evaluate((box) => { box.scrollTop = 0; });
await shot('inspector');

await page.goto(`${URL_}/#/`);
await page.locator('.card table').waitFor();
await page.goto(`${URL_}/#/theory`);
await page.locator('.theory').waitFor();

console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'No console errors and no external requests.');
await browser.close();
