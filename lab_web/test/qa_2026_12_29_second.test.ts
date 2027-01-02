// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** QA 2026-12-29, second pass: the update notice, the reload after a deploy, and Tab in a dialog. Each test failed before its repair. */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadedAgain, loadedFine } from '../src/offline/gone';
import { besideDialog, trapDialogTab } from '../src/ui/dialog';

const PAGE = 'a'.repeat(64), OLDER = 'b'.repeat(64);

describe('"New version ready"', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });
  const start = async (reply: Record<string, unknown>) => {
    vi.stubEnv('PROD', true);
    const controller = { postMessage: (_m: unknown, [port]: MessagePort[]) => port.postMessage(reply) };
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { querySelector: () => ({ getAttribute: () => PAGE }), addEventListener: () => {}, visibilityState: 'visible' });
    vi.stubGlobal('navigator', { serviceWorker: { controller, addEventListener: () => {} } });
    const u = await import('../src/offline/updates');
    u.initUpdates();
    await u.workerPathsReady();
    return u;
  };
  it('does not show on a page that is newer than the worker that answers it (it loaded the new build from the server)', async () => {
    expect((await start({ version: OLDER, pins: true, retained: false })).updateReady()).toBe(false);
  });
  it('still shows when the worker holds a newer build and keeps this page’s', async () => {
    expect((await start({ version: OLDER, pins: true, retained: true })).updateReady()).toBe(true);
  });
});

describe('The one reload after a deploy', () => {
  const browser = () => {
    const w = { history: { state: null as unknown, replaceState(s: unknown) { w.history.state = s; } }, navigator: { onLine: true }, location: { reload: vi.fn() } };
    return w;
  };
  const gone = new Error('Failed to fetch dynamically imported module: /coco-labs/assets/x.js');
  it('happens again after the next deploy, once the page had loaded', () => {
    const w = browser();
    expect(loadedAgain(gone, w as never)).toBe(true);
    expect(loadedAgain(gone, w as never)).toBe(false);   // the reload itself failed too: the error page, not a loop
    loadedFine(w as never);
    expect(loadedAgain(gone, w as never)).toBe(true);
    expect(w.location.reload).toHaveBeenCalledTimes(2);
  });
  it('is marked as loaded when a page has been shown', () => {
    expect(readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8')).toMatch(/loadedFine\(\)/);
  });
});

describe('Tab in a dialog', () => {
  const el = (tag: string) => ({ tagName: tag, tabIndex: 0, hasAttribute: () => false, getClientRects: () => [1], focus: vi.fn() });
  const close = el('BUTTON'), text = el('TEXTAREA'), go = el('A');
  const dialog = { querySelectorAll: (sel: string) => [close, text, go].filter((e) => sel.split(',').some((s) => s.trim().split(/[[:]/)[0].toUpperCase() === e.tagName)) };
  const press = (shiftKey: boolean) => { const preventDefault = vi.fn(); trapDialogTab({ key: 'Tab', shiftKey, ctrlKey: false, metaKey: false, altKey: false, currentTarget: dialog, preventDefault } as never); return preventDefault; };
  afterEach(() => vi.unstubAllGlobals());
  it('Shift+Tab from the text box of "Report a problem" goes back to Close, not to the last button', () => {
    vi.stubGlobal('document', { activeElement: text });
    expect(press(true)).not.toHaveBeenCalled();
    expect(go.focus).not.toHaveBeenCalled();
  });
  it('still wraps at the real ends', () => {
    vi.stubGlobal('document', { activeElement: close });
    expect(press(true)).toHaveBeenCalled();
    expect(go.focus).toHaveBeenCalled();
  });
});

describe('A press beside a dialog', () => {
  const rect = { left: 100, top: 50, right: 660, bottom: 850 };
  it('closes it; a press on its own scroll bar or border does not (the text in "Report a problem" was lost)', () => {
    expect(besideDialog(rect, 50, 300)).toBe(true);
    expect(besideDialog(rect, 400, 900)).toBe(true);
    expect(besideDialog(rect, 655, 400)).toBe(false);   // the scroll bar, inside its right edge
    expect(besideDialog(rect, 100, 50)).toBe(false);
  });
  it('is what Dialog asks', () => {
    expect(readFileSync(new URL('../src/design/Dialog.tsx', import.meta.url), 'utf8')).toMatch(/besideDialog\(/);
  });
});
