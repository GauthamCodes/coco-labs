// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: a drive begins by itself. The picture of the place is there at once, the live world takes its place, and COCO can be driven as soon as its model
 * runs: no loading page and no button in between (until V10 every check pressed "Drive COCO" there). A phone that is held upright is asked to turn; a
 * check turns it sideways, as a person would (2026-12-29: Drive is sideways only; there is no "Drive upright"). A round shows its first picture and then
 * waits for whoever drives.
 */

/** Wait until COCO can be driven on this page. */
export async function begin(page, { timeout = 240000 } = {}) {
  await page.locator('[data-testid=turn-phone], main[data-ready=true]').first().waitFor({ state: 'attached', timeout });
  if (await page.getByTestId('turn-phone').isVisible()) {
    const v = page.viewportSize();
    if (v && v.height > v.width) await page.setViewportSize({ width: v.height, height: v.width });
  }
  await page.waitForFunction(() => !!document.querySelector('main[data-ready=true]') && !document.querySelector('[data-testid=turn-phone]') && ((window.__cocoGame?.tick?.tick ?? 0) > 2 || (!!window.__cocoGame?.tick && !!window.__cocoGame.session?.waits)), null, { timeout });
}
