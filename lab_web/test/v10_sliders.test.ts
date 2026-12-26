// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V10: a thumb that scrolls past a slider does not move it (src/design/sliders.ts). The real thing, with a finger, is in tools/v9/learn_check.mjs. */
import { afterEach, beforeEach, expect, it } from 'vitest';

class Field extends EventTarget { private v = '0'; type = 'range'; get value() { return this.v; } set value(x: string) { this.v = x; } }
const world = globalThis as unknown as { HTMLInputElement?: unknown }, before = world.HTMLInputElement;
beforeEach(() => { world.HTMLInputElement = Field; });
afterEach(() => { world.HTMLInputElement = before; });

it('puts a slider back when the finger on it was scrolling, and leaves a drag, a tap and a mouse alone', async () => {
  const { holdSliders } = await import('../src/design/sliders');
  const doc = new EventTarget(), field = new Field(), told: string[] = [];
  holdSliders(doc as unknown as Document);
  for (const type of ['input', 'change']) field.addEventListener(type, () => told.push(`${type} ${field.value}`));
  const pointer = (type: string, target: unknown = field, pointerType = 'touch') => { const e = new Event(type); Object.defineProperties(e, { target: { value: target }, pointerType: { value: pointerType } }); doc.dispatchEvent(e); };
  field.value = '22';
  pointer('pointerdown'); field.value = '-2'; pointer('pointercancel');
  expect([field.value, told]).toEqual(['22', ['input 22', 'change 22']]);
  pointer('pointerdown'); field.value = '12'; pointer('pointerup'); pointer('pointercancel');
  expect(field.value).toBe('12');
  pointer('pointerdown', field, 'mouse'); field.value = '30'; pointer('pointercancel');
  expect(field.value).toBe('30');
  pointer('pointerdown', new EventTarget()); field.value = '31'; pointer('pointercancel');
  expect([field.value, told.length]).toEqual(['31', 2]);
});
