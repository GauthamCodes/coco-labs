// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: a thumb that scrolls past a slider does not move it. A browser moves a slider as soon as it is touched, and only then finds out that the finger is scrolling
 * the page; it says so with a `pointercancel`. Then the slider goes back to where it was. (Somebody who had never seen the site read a chapter with numbers that
 * their own scrolling had changed, 2026-12-26.) A tap and a drag along the line stay as they are.
 */
export function holdSliders(doc: Document = document): void {
  let held: { el: HTMLInputElement; value: string } | null = null;
  doc.addEventListener('pointerdown', (e) => {
    const el = e.target;
    held = e.pointerType === 'touch' && el instanceof HTMLInputElement && el.type === 'range' ? { el, value: el.value } : null;
  }, true);
  doc.addEventListener('pointerup', () => { held = null; }, true);
  doc.addEventListener('pointercancel', () => {
    if (!held) return;
    const { el, value } = held;
    held = null;
    if (el.value === value) return;
    // (past React, which keeps the value a field was given; the event tells it)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true }));
  }, true);
}
