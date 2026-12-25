// R2: debug helper -- upload one file to the Studio, run it, print what the page says.
//   node tools/r2/studio_debug.mjs SITE FILE.py [--compare]
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const [site, file] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await (await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } })).newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.type(), m.text().slice(0, 400)); });
await page.goto(`${site}?view=workbench&tab=studio`);
await page.locator('[data-testid=studio-editor] .cm-content').waitFor({ timeout: 120000 });
await page.locator('.studio-upload input').setInputFiles({ name: basename(file), mimeType: 'text/x-python', buffer: readFileSync(file) });
await page.waitForTimeout(300);
if (process.argv.includes('--compare')) await page.locator('[data-testid=studio-rival]').selectOption({ index: 1 });
await page.locator('[data-testid=studio-run]').click();
for (let i = 0; i < 1200; i++) {
  await page.waitForTimeout(500);
  const all = await page.locator('[data-testid^=studio-status-]').evaluateAll((cells) => cells.map((c) => c.dataset.status));
  if (all.length ? !all.includes('running') : await page.locator('[data-testid=studio-guard]').count()) break;
}
for (const id of ['studio-says-0', 'studio-results', 'studio-validation', 'studio-console', 'studio-guard']) {
  const part = page.getByTestId(id).first();
  if (!await part.count()) continue;
  await part.evaluate((el) => { const fold = el.closest('details'); if (fold) fold.open = true; });
  console.log(`--- ${id}\n${(await part.innerText()).slice(0, 3000)}`);
}
await browser.close();
