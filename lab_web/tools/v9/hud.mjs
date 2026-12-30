// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: what stays on the world while driving, and where it is. Shared by the checks of Drive's layout. */

/** Everything drawn over the world while driving; the passing messages aside. The map stands with the laser's scale and the speed (V10); View and Map stand by the main button (2026-12-29). */
export const DRIVE_HUD = { map: '.dr-gauge', label: '.dr-corner', stick: '.dr-joy', action: '[data-testid="hud-primary"]', thumbs: '.dr-thumb', STOP: '.dr-stop', note: '.dr-note' };

/** In the page: each part's box, the pairs that overlap, and the parts that are cut off by the edge of the screen. */
export const hudGeometry = (page, hud = DRIVE_HUD) => page.evaluate((hud) => {
  const parts = [];
  for (const [name, sel] of Object.entries(hud)) for (const el of document.querySelectorAll(sel)) {
    const b = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (b.width < 1 || b.height < 1 || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    parts.push({ name, left: b.left, top: b.top, right: b.right, bottom: b.bottom });
  }
  const clashes = [];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = parts[i], b = parts[j];
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) clashes.push(`${a.name} x ${b.name}`);
  }
  const cut = parts.filter((p) => p.left < -0.5 || p.top < -0.5 || p.right > innerWidth + 0.5 || p.bottom > innerHeight + 0.5).map((p) => p.name);
  return { parts, clashes, cut };
}, hud);
