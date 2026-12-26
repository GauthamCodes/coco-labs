// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9 (Gautham, 2026-12-25): the offline copy is about 14 MB, so it is fetched for somebody who drives, opens a page that needs
 * Python or installs the app, and for nobody else (V10: not for a drive that Home only gets ready, and not where data is to be saved); and an open page that has no copy goes on after a new version was published.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ahead, loadedAgain } from '../src/offline/gone';
import { LAB_WEB } from './helpers';

const files = (dir: string): string[] => readdirSync(join(LAB_WEB, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []));
const read = (path: string) => readFileSync(join(LAB_WEB, path), 'utf-8');

describe('the offline copy', () => {
  it('has one door, and only what runs Python and what installs the app go through it', () => {
    const all = files('src');
    expect(all.filter((f) => /serviceWorker\.register\(/.test(read(f)))).toEqual(['src/offline/register.ts']);
    expect(all.filter((f) => /keepOfflineCopy\(/.test(read(f))).sort()).toEqual(['src/arena/worker_pool.ts', 'src/game/PlayGame.tsx', 'src/offline/install.ts', 'src/offline/register.ts', 'src/studio/sandbox.ts']);
    // every worker that runs Python is made in one of those two places, and warming one up ahead of a click is not using it
    expect(all.filter((f) => /new Worker\(/.test(read(f))).sort()).toEqual(['src/arena/worker_pool.ts', 'src/studio/sandbox.ts']);
    const warm = read('src/arena/worker_pool.ts').match(/export async function warmModel[^]*?\n}\n/)![0];
    expect(warm).not.toContain('keepOfflineCopy');
    // V10: a session is made ahead, for Home as for the driving page, and only the page that drives says that somebody does
    expect(read('src/game/session.ts')).toMatch(/new ArenaClient\(\{[^]*?\}, \{ ahead: true/);
    expect(read('src/arena/worker_pool.ts')).toMatch(/if \(!ahead\) keepOfflineCopy\(\);/);
    expect(read('src/game/PlayGame.tsx')).toMatch(/\.driven = true;\n\s*keepOfflineCopy\(\);/);
    expect(read('src/offline/register.ts')).toMatch(/\(waits\(\) && !wanted\)\) return;/);
    // Home and the Drive page warm it up only for a mouse that comes near the button, never for a thumb that scrolls past
    for (const f of all.filter((x) => /warmModel\(\)/.test(read(x)) && !/worker_pool|main\.tsx/.test(x))) expect(read(f), f).toMatch(/pointerType === 'mouse'[^\n]*warmModel\(\)/);
  });
});

describe('an open page after a new version was published', () => {
  const w = (state: unknown = null, onLine = true) => {
    const history = { state, replaceState: vi.fn((s: unknown) => { history.state = s; }) };
    return { history, navigator: { onLine }, location: { reload: vi.fn() } };
  };
  const gone = ['Failed to fetch dynamically imported module: https://x/assets/Contents-a.js', 'error loading dynamically imported module', 'Importing a module script failed.', 'Unable to preload CSS for /assets/contents-a.css'].map((m) => new Error(m));

  it('loads the address again once when a file of its own version is gone, in every browser’s words', () => {
    for (const e of gone) {
      const page = w({ from: 'a page' });
      expect(loadedAgain(e, page as never), e.message).toBe(true);
      expect(page.location.reload).toHaveBeenCalledTimes(1);
      expect(page.history.state).toEqual({ from: 'a page', cocoAgain: true });
      // the second time the file is missing for another reason: then the page says so
      expect(loadedAgain(e, page as never)).toBe(false);
      expect(page.location.reload).toHaveBeenCalledTimes(1);
    }
  });
  it('does not for any other error, nor without a connection', () => {
    expect(loadedAgain(new Error('Cannot read properties of undefined'), w() as never)).toBe(false);
    expect(loadedAgain(gone[0], w(null, false) as never)).toBe(false);
  });
  it('V10: what is fetched ahead may break off; its styles are asked for once more, because Vite never does', async () => {
    const added: object[] = [], doc = { createElement: (tag: string) => ({ tag }), head: { append: (x: object) => { added.push(x); } } } as unknown as Document;
    ahead(() => Promise.reject(new Error('Unable to preload CSS for http://127.0.0.1/coco-labs/assets/GameApp-x.css')), doc);
    ahead(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module: http://127.0.0.1/coco-labs/assets/GameApp-x.js')), doc);
    ahead(() => Promise.resolve(), doc);
    await new Promise((r) => { setTimeout(r); });
    expect(added).toEqual([{ tag: 'link', rel: 'stylesheet', href: 'http://127.0.0.1/coco-labs/assets/GameApp-x.css' }]);
  });
});
