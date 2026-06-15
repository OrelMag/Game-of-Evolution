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
  await page.selectOption('#ctrl-speed', '0');
  await page.click('#btn-run');
  const selectedId = await page.locator('.population-card').first().getAttribute('data-individual-id');
  await page.locator('.population-card').first().click();
  assert.match(await page.textContent('#individual-title'), /#\d+/);
  assert.equal(await page.locator('.diploid-part').count(), 15);

  await page.click('[data-view="ancestry-view"]');
  await page.waitForSelector('.ancestry-node');
  assert.ok(await page.locator('.ancestry-edge').count() >= 2);
  assert.ok(await page.locator('.ancestry-node').count() > 1);
  await page.locator(`.ancestry-node:not([data-id="${selectedId}"])`).first().click();
  assert.notEqual(
    await page.locator('#individual-title').textContent(),
    `Individual #${selectedId}`,
  );

  await page.click('[data-view="charts-view"]');
  assert.ok(await page.locator('#allele-chart').isVisible());
  assert.ok(await page.locator('#entropy-chart').isVisible());
  await page.click('[data-view="lineage-view"]');
  assert.ok(await page.locator('.lineage-path-card').count() > 1);
  await page.click('#btn-edit-founder');
  assert.equal(await page.locator('.diploid-editor-row').count(), 15);
  await page.click('.cancel-founder');
});
