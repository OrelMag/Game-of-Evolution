import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { chromium } from 'playwright';

test('population simulation renders and exposes diploid details', { timeout: 30000 }, async t => {
  const server = spawn('npx', ['serve', '.', '-l', '4173'], {
    cwd: new URL('..', import.meta.url),
    shell: true,
    stdio: 'ignore',
  });
  t.after(() => server.kill());
  await new Promise(resolve => setTimeout(resolve, 1800));

  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  await page.click('#btn-run');
  await page.click('.population-card');
  assert.match(await page.textContent('#individual-title'), /Individual #/);
  assert.equal(await page.locator('.diploid-part').count(), 15);
  await page.click('[data-view="charts-view"]');
  assert.ok(await page.locator('#allele-chart').isVisible());
});
