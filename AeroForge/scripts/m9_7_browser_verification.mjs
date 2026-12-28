// Reproducible local-browser acceptance. No runtime/app dependency is added.
// Set AEROFORGE_PLAYWRIGHT_MODULE to an installed playwright module and optionally AEROFORGE_BROWSER_EXE.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.AEROFORGE_PLAYWRIGHT_MODULE ?? 'playwright');
const baseUrl = process.argv[2] ?? 'http://127.0.0.1:5173';
const mode = process.argv[3] ?? 'development';
const downloads = join(tmpdir(), `aeroforge-m97-${mode}-downloads`);
mkdirSync(downloads, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.AEROFORGE_BROWSER_EXE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1100 } });
const page = await context.newPage(); page.setDefaultTimeout(12000);
const evidence = { mode, baseUrl, browser: browser.version(), runAtUtc: new Date().toISOString(), status: 'running', checks: [], downloads: [], pageErrors: [] };
page.on('pageerror', (e) => evidence.pageErrors.push(e.message));
const check = async (name, action) => { await action(); evidence.checks.push({ name, passed: true }); };
const sizing = page.getByRole('region', { name: 'Integrated propulsion sizing inspector', exact: true });
const mass = page.getByRole('region', { name: 'Aircraft mass and loading inspector', exact: true });
const clickTab = (name) => page.getByRole('button', { name, exact: true }).click();
const status = async (locator, expected) => { await locator.getByRole('status').filter({ hasText: expected }).waitFor(); };
async function exportFile(label, extension, expectedKind) {
  const promised = page.waitForEvent('download'); await sizing.getByRole('button', { name: label, exact: true }).click();
  const download = await promised; assert.equal(await download.failure(), null);
  const path = join(downloads, `${expectedKind}.${extension}`); await download.saveAs(path); assert.ok(existsSync(path));
  const bytes = readFileSync(path); assert.ok(bytes.length > 0);
  if (extension === 'json') { const data = JSON.parse(bytes.toString('utf8')); assert.equal(data.result.status, 'complete'); assert.equal(data.request.candidates[0].kind, expectedKind); assert.equal(data.request.design.massKg, 1200); }
  else { const csv = bytes.toString('utf8'); assert.ok(csv.startsWith('candidate,status,point,rpm,thrust_N,required_thrust_N,shaft_W,source_W,fuel_kg_h,current_A')); assert.ok(csv.trim().split('\n').length >= 2); }
  evidence.downloads.push({ path, suggestedName: download.suggestedFilename(), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), contentChecked: true });
}
try {
  await page.goto(baseUrl); await clickTab('Performance');
  await check('Electric prescribed point and static propeller equilibrium', async () => {
    const electric = page.locator('.electric-propulsion-workspace'); assert.match(await electric.innerText(), /SUPPORTED/);
    await page.getByLabel('Propeller library selection').selectOption({ label: 'APC 10x6 Slow Flyer' });
    await page.getByLabel('Propeller map condition', { exact: true }).selectOption('static');
    await page.getByLabel('Effective controller command').fill('0.4');
    assert.match(await electric.innerText(), /CONVERGED-ADMISSIBLE/); assert.ok(await electric.locator('.propeller-intersection').count());
  });
  await check('Electric forward unsupported coverage stays explicit', async () => {
    await page.getByLabel('Propeller map condition', { exact: true }).selectOption('forward-flight'); await page.getByLabel('Propeller axial inflow m/s').fill('100');
    assert.doesNotMatch(await page.locator('.electric-propulsion-workspace').innerText(), /CONVERGED-ADMISSIBLE/);
  });
  await clickTab('Piston propulsion');
  await check('Piston equilibrium, throttle, fuel and endurance', async () => {
    const piston = page.locator('.piston-propulsion-workspace'); assert.match(await piston.innerText(), /CONVERGED-ADMISSIBLE/);
    assert.ok(await piston.locator('.piston-intersection').count()); const initial = await piston.innerText();
    await page.getByLabel('Piston throttle', { exact: true }).fill('.08'); assert.notEqual(await piston.innerText(), initial); assert.match(await piston.innerText(), /CONVERGED-ADMISSIBLE/);
    assert.match(await piston.innerText(), /Constant operating point only/); await page.getByLabel('Piston throttle', { exact: true }).fill('.1');
  });
  await check('Piston invalid altitude', async () => { await page.getByLabel('Piston altitude', { exact: true }).fill('3000'); assert.doesNotMatch(await page.locator('.piston-propulsion-workspace').innerText(), /CONVERGED-ADMISSIBLE/); await page.getByLabel('Piston altitude', { exact: true }).fill('0'); });
  await clickTab('Aircraft mass & loading');
  await check('Mass closure, CG envelope and missing inertia', async () => {
    await mass.getByRole('button', { name: 'Calculate mass & cases', exact: true }).click(); const text = await mass.innerText(); assert.match(text, /1200.00 kg/); assert.match(text, /3.0275/); assert.match(text, /inertia: unavailable/); assert.equal(await mass.getByRole('img', { name: 'Aircraft loading CG envelope' }).locator('circle').count(), 2);
  });
  await check('Mass invalid and stale handling', async () => {
    await mass.getByLabel('Component mass kg', { exact: true }).fill('-1'); await status(mass, 'STALE'); await mass.getByRole('button', { name: 'Calculate mass & cases', exact: true }).click(); await status(mass, 'INVALID'); await mass.getByLabel('Component mass kg', { exact: true }).fill('600'); await mass.getByRole('button', { name: 'Calculate mass & cases', exact: true }).click();
  });
  await check('Mass loading cases and explicit inertia assumptions', async () => {
    for (const name of ['Airframe', 'Installed propulsion', 'Energy storage', 'Payload']) { await mass.getByRole('button', { name: new RegExp(name) }).click(); await mass.getByLabel('Component inertia assumption', { exact: true }).selectOption('point-mass'); }
    await mass.getByRole('button', { name: /Airframe/ }).click(); await mass.getByLabel('Component inertia assumption', { exact: true }).selectOption('uniform-box');
    for (const [axis, value] of [['x', '2'], ['y', '4'], ['z', '6']]) await mass.getByLabel(`Box ${axis} dimension m`, { exact: true }).fill(value);
    await mass.getByRole('button', { name: 'Calculate mass & cases', exact: true }).click(); assert.match(await mass.innerText(), /inertia: complete/); assert.match(await mass.innerText(), /3096.19/);
    await mass.getByLabel('Aircraft loading case', { exact: true }).selectOption('no-payload'); assert.match(await mass.innerText(), /1030.00 kg/); await mass.getByLabel('Aircraft loading case', { exact: true }).selectOption('nominal');
    await mass.getByRole('button', { name: 'Refresh from legacy masses', exact: true }).click();
  });
  await clickTab('Integrated sizing');
  await check('Candidate electric sizing and budget', async () => { await sizing.getByRole('button', { name: 'Calculate integrated sizing', exact: true }).click(); await status(sizing, 'COMPLETE'); assert.match(await sizing.innerText(), /feasible/); assert.equal(await sizing.getByRole('img', { name: 'Integrated sizing thrust comparison' }).count(), 1); });
  await check('Observe and inspect electric JSON/CSV files', async () => { await exportFile('Export sizing JSON', 'json', 'electric'); await exportFile('Export sizing CSV', 'csv', 'electric'); });
  await check('Sizing invalid reserve and stale exports', async () => {
    await sizing.getByLabel('Sizing reserve fraction', { exact: true }).fill('1'); await status(sizing, 'STALE'); assert.equal(await sizing.getByRole('button', { name: 'Export sizing JSON', exact: true }).isDisabled(), true);
    await sizing.getByRole('button', { name: 'Calculate integrated sizing', exact: true }).click(); await status(sizing, 'INVALID'); await sizing.getByLabel('Sizing reserve fraction', { exact: true }).fill('.2');
  });
  await check('Shared mass draft invalidates integrated results', async () => {
    await sizing.getByRole('button', { name: 'Calculate integrated sizing', exact: true }).click(); await status(sizing, 'COMPLETE');
    await clickTab('Aircraft mass & loading'); await mass.getByLabel('Component mass kg', { exact: true }).fill('601'); await clickTab('Integrated sizing'); await status(sizing, 'STALE'); await sizing.getByRole('button', { name: 'Calculate integrated sizing', exact: true }).click(); await status(sizing, 'COMPLETE');
    await clickTab('Aircraft mass & loading'); await mass.getByLabel('Component mass kg', { exact: true }).fill('600'); await clickTab('Integrated sizing');
  });
  await check('Candidate piston sizing', async () => { await sizing.getByLabel('Sizing propulsion system', { exact: true }).selectOption('piston'); await sizing.getByRole('button', { name: 'Calculate integrated sizing', exact: true }).click(); await status(sizing, 'COMPLETE'); });
  await check('Imported analytical piston fuel/CG/inertia and observed exports', async () => {
    await sizing.getByLabel('Import integrated sizing JSON', { exact: true }).setInputFiles(resolve('docs/validation/m9_6_piston_fixture_request.json')); await sizing.getByText('Imported full request active.', { exact: false }).waitFor();
    await sizing.getByRole('button', { name: 'Calculate integrated sizing', exact: true }).click(); await status(sizing, 'COMPLETE'); const text = await sizing.innerText(); assert.match(text, /1.01405 \/ 1.00773/); assert.match(text, /6.114 \/ 6.063/);
    await exportFile('Export sizing JSON', 'json', 'piston'); await exportFile('Export sizing CSV', 'csv', 'piston');
  });
  await check('Imported stale revision is not repaired silently', async () => {
    const stale = JSON.parse(readFileSync('docs/validation/m9_6_piston_fixture_request.json', 'utf8')); stale.currentMassRevision++;
    await sizing.getByLabel('Import integrated sizing JSON', { exact: true }).setInputFiles({ name: 'stale.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(stale)) });
    await sizing.getByRole('button', { name: 'Calculate integrated sizing', exact: true }).click(); await status(sizing, 'STALE');
  });
  await check('Navigation outside M9 and authoritative mass preserved', async () => { await clickTab('Mission'); await clickTab('Performance'); assert.match(await page.locator('main').innerText(), /1200 kg/); assert.equal(evidence.pageErrors.length, 0); });
  evidence.status = 'passed';
} catch (error) { evidence.status = 'failed'; evidence.failure = String(error.stack ?? error); process.exitCode = 1; }
finally {
  const out = `docs/validation/m9_7_browser_${mode}.json`; writeFileSync(out, JSON.stringify(evidence, null, 2) + '\n');
  console.log(JSON.stringify({ status: evidence.status, checks: evidence.checks.length, downloads: evidence.downloads.length, failure: evidence.failure, report: out }));
  await context.close(); await browser.close();
}
