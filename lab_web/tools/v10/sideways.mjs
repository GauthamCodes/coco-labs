// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: driving on a phone held sideways: from Home into a drive and out again, a challenge, a link straight into a drive, a browser that refuses to turn the
 * screen, and the phone's own way back. No emulator can turn a screen, so the page gets stand-ins for the two calls: they change the window's size as a
 * phone would, or refuse as an iPhone does. What a real phone does with the lock itself, only a real phone can show.
 *
 *   node tools/v10/sideways.mjs SITE OUTDIR [part …] [--size 915,412] [--gpu nvidia|intel]        parts: home link refused challenge back
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2), opt = (n, d) => { const k = args.indexOf(n); return k < 0 ? d : args.splice(k, 2)[1]; }, [W, H] = opt('--size', '915,412').split(',').map(Number), gpu = opt('--gpu', 'nvidia'), [site, out, ...only] = args;
const env = gpu === 'nvidia' ? { ...process.env, __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } : { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json' };
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'], env }), up = { width: 412, height: 915 }, side = { width: W, height: H };
let bad = 0;
const say = (ok, what, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', what, more); };

/** A phone, held upright; `refuses`: it gives neither the whole screen nor a turn. */
async function phone(refuses = false) {
  const context = await browser.newContext({ viewport: up, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true }), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  let last = 'portrait', busy = Promise.resolve();   // (what was asked last is how it stands in the end)
  await page.exposeBinding('v10turn', async (_, to) => { last = to; await new Promise((r) => setTimeout(r, 200)); busy = busy.then(() => page.setViewportSize(last === 'landscape' ? side : up)); await busy; });
  await page.addInitScript((refuses) => {
    let whole = null; const said = window.v10said = [], change = () => document.dispatchEvent(new Event('fullscreenchange'));
    Object.defineProperty(Document.prototype, 'fullscreenElement', { get: () => whole, configurable: true });
    Element.prototype.requestFullscreen = async function () { said.push(`whole screen${navigator.userActivation?.isActive ? '' : ' without a tap'}`); if (refuses) throw new TypeError('refused'); whole = this; change(); };
    const left = async (why) => { if (!whole) return; whole = null; said.push(why); change(); await window.v10turn('portrait'); };
    Document.prototype.exitFullscreen = () => left('out of the whole screen');
    window.v10back = () => left('the way back');   // the phone's own way back leaves the whole screen first, and with it the lock
    const o = ScreenOrientation.prototype;
    o.lock = async (to) => { said.push(`lock ${to}`); if (refuses || (to === 'landscape' && !whole)) throw new DOMException('refused', 'NotSupportedError'); if (to === 'landscape') await window.v10turn(to); };
    o.unlock = () => { said.push('unlock'); };
  }, refuses);
  return { page, errors, said: () => page.evaluate(() => window.v10said.splice(0).join(', ')), close: () => context.close() };
}
const shape = (page) => page.evaluate(() => `${innerWidth} x ${innerHeight}`), sideways = `${W} x ${H}`, held = '412 x 915', drives = (page) => page.waitForFunction(() => document.querySelector('main[data-ready=true]:not([data-wait])') && window.__cocoGame?.renderer.cam.mode === 'chase' && !window.__cocoGame.renderer.cam.flying, null, { timeout: 40000 });
const parts = {
  async home() {
    const { page, errors, said, close } = await phone();
    await page.goto(site); await page.waitForFunction(() => window.__cocoStage?.session?.lastTick, null, { timeout: 40000 }); await page.screenshot({ path: join(out, 'home-1-before.png') });
    // one picture after another from the tap until COCO can be driven: none may be empty, and none stretched
    const film = []; let on = true;
    const camera = (async () => { while (on) film.push([await page.evaluate(() => { const c = document.querySelector('canvas[data-live]'); return c && getComputedStyle(c).objectFit !== 'cover' ? c.width / c.height / (c.clientWidth / c.clientHeight) : 1; }), await page.screenshot({ scale: 'css' })]); })();
    await page.getByTestId('home-drive').tap(); await drives(page); on = false; await camera;
    film.forEach(([, f], k) => writeFileSync(join(out, `film-${String(k).padStart(3, '0')}.png`), f)); say(film.every(([r]) => Math.abs(r - 1) < 0.02), `${film.length} pictures of the way, none stretched`);
    say(await shape(page) === sideways, 'Drive COCO turns the screen in the same tap', await said()); await page.waitForTimeout(300); await page.screenshot({ path: join(out, 'home-2-driving.png') });
    await page.getByTestId('g1-pause').tap().catch(() => page.locator('.dr-pause').tap()); await page.waitForTimeout(300); await page.screenshot({ path: join(out, 'home-3-pause.png') });
    await page.locator('.dr-sheet a', { hasText: /^Home/ }).first().tap(); await page.waitForSelector('[data-testid=home-drive]'); await page.waitForTimeout(700);
    say(await shape(page) === held, 'Pause, then Home: upright again', await said()); await page.screenshot({ path: join(out, 'home-4-out.png') });
    await page.getByTestId('home-drive').tap(); await drives(page); await said(); await page.goBack(); await page.waitForSelector('[data-testid=home-drive]'); await page.waitForTimeout(700);
    say(await shape(page) === held, 'the way back: upright again', await said());
    // back while the screen is still turning
    await page.getByTestId('home-drive').tap(); await page.goBack(); await page.waitForTimeout(1500);
    say(await shape(page) === held, 'back while it is still turning: not stuck', await said());
    say(!errors.length, 'no errors', errors.join(' | ')); await close();
  },
  async link() {
    const { page, errors, said, close } = await phone();
    await page.goto(`${site}?view=play&game=free&world=depot`); await page.getByTestId('turn-phone').waitFor(); await page.waitForFunction(() => document.querySelector('canvas[data-live]')); await page.waitForTimeout(400);
    say(true, 'a link asks for the phone to be turned', await said()); await page.screenshot({ path: join(out, 'link-1-ask.png') });
    say(await page.evaluate(() => !document.querySelector('.dr-stop') && getComputedStyle(document.querySelector('.dr-hud')).visibility === 'hidden'), 'nothing else can be pressed there');
    await page.setViewportSize(side); await drives(page); await page.waitForTimeout(300); say(true, 'turned by hand, it drives by itself'); await page.screenshot({ path: join(out, 'link-2-turned.png') });
    await page.reload(); await page.setViewportSize(up); await page.getByTestId('turn-phone').waitFor(); await page.getByTestId('turn-again').tap(); await drives(page);
    say(await shape(page) === sideways, 'its button turns the screen', await said()); say(!errors.length, 'no errors', errors.join(' | ')); await close();
  },
  async refused() {
    const { page, errors, said, close } = await phone(true);
    await page.goto(site); await page.waitForFunction(() => window.__cocoStage?.session?.world, null, { timeout: 40000 }); await page.getByTestId('home-drive').tap(); await page.getByTestId('turn-phone').waitFor();
    say(true, 'a browser that refuses: the drive asks', await said()); await page.waitForTimeout(300); await page.screenshot({ path: join(out, 'refused-1.png') });
    await page.getByTestId('turn-again').tap(); await page.locator('.dr-turn [role=status]').waitFor(); await page.screenshot({ path: join(out, 'refused-2-again.png') }); say(true, 'the button tries again and says what it found', await said());
    // 2026-12-29: Drive is sideways only, so there is no "Drive upright": the phone is turned by hand, and the drive begins
    say(!(await page.getByTestId('drive-upright').count()), 'there is no way to drive upright');
    await page.setViewportSize(side); await drives(page); await page.waitForTimeout(300); say(await shape(page) === sideways, 'turned by hand, it drives sideways', await said()); await page.screenshot({ path: join(out, 'refused-3-turned.png') });
    await page.setViewportSize(up); await page.getByTestId('turn-phone').waitFor(); say(await page.evaluate(() => !!document.querySelector('.dr-stop') && !!document.querySelector('[data-testid=g1-pause-menu]')), 'turned upright again, it asks again: the drive pauses and STOP stays');
    say(!errors.length, 'no errors', errors.join(' | ')); await close();
  },
  async challenge() {
    const { page, errors, said, close } = await phone();
    await page.goto(`${site}?view=play`); await page.locator('main a').first().waitFor(); await page.screenshot({ path: join(out, 'challenge-1-choose.png') });
    await page.locator('a', { hasText: 'Fetch a coloured rod' }).first().tap(); await drives(page); await page.waitForTimeout(500); say(await shape(page) === sideways, 'a challenge turns the screen', await said()); await page.screenshot({ path: join(out, 'challenge-2-driving.png') });
    await page.goBack(); await page.locator('a', { hasText: 'Fetch a coloured rod' }).first().waitFor(); await page.waitForTimeout(500); say(await shape(page) === held, 'back to the challenges, upright', await said());
    say(!errors.length, 'no errors', errors.join(' | ')); await close();
  },
  async back() {
    const { page, errors, said, close } = await phone();
    await page.goto(site); await page.waitForFunction(() => window.__cocoStage?.session?.lastTick, null, { timeout: 40000 }); await page.getByTestId('home-drive').tap(); await drives(page); await said();
    // 2026-12-30: Drive is sideways only, so an upright phone is asked to turn before anything else can be pressed; Pause waits behind that
    await page.evaluate(() => window.v10back()); await page.getByTestId('turn-phone').waitFor(); await page.waitForTimeout(400); say(await shape(page) === held && await page.evaluate(() => !!document.querySelector('.dr-stop') && getComputedStyle(document.querySelector('.dr-sheet')).visibility === 'hidden'), 'the phone’s way back: out of the whole screen; COCO waits, STOP stays, and the page asks for the phone to be turned', await said()); await page.screenshot({ path: join(out, 'back-1-asks.png') });
    await page.getByTestId('turn-again').tap(); await page.locator('.dr-sheet').waitFor(); await page.waitForTimeout(600); say(await shape(page) === sideways, 'its button turns it again, and Pause is there', await said()); await page.screenshot({ path: join(out, 'back-2-pause.png') });
    await page.locator('.dr-sheet button', { hasText: 'Keep driving' }).first().tap(); await page.waitForTimeout(900); say(await shape(page) === sideways && !(await page.locator('.dr-sheet').count()), 'Keep driving goes on', await said());
    await page.evaluate(() => window.v10back()); await page.getByTestId('turn-phone').waitFor(); await page.goBack(); await page.getByTestId('home-drive').waitFor(); await page.waitForTimeout(500); say(await shape(page) === held, 'back twice leads Home, upright', await said());
    say(!errors.length, 'no errors', errors.join(' | ')); await close();
  },
};
try { await Promise.all((only.length ? only : Object.keys(parts)).map((k) => parts[k]().catch((e) => say(false, k, String(e).slice(0, 400))))); } finally { await browser.close(); }
console.log(bad ? `${bad} wrong` : 'all of it works'); process.exitCode = bad ? 1 : 0;
