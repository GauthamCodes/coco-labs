// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * Gautham, 2026-12-29: "play mode only needs to be in landscape". A phone held upright gets the screen that asks to turn it, and
 * nothing to drive with; there is no "Drive upright" any more. A tablet and a computer are as before. MODEL.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TurnPhone, turnWait } from '../src/drive/Turn';

describe('Drive on a phone is sideways only', () => {
  it('a phone held upright is asked to turn, whether or not the drive has begun', () => {
    expect(turnWait({ hand: true, upright: true, busy: false })).toBe('ask');
    expect(turnWait({ hand: true, upright: true, busy: true })).toBe('turning');
    expect(turnWait({ hand: true, upright: false, busy: false })).toBe('no');
  });
  it('a tablet or a computer is never asked', () => {
    expect(turnWait({ hand: false, upright: true, busy: false })).toBe('no');
  });
  it('the screen that asks has no way to drive upright', () => {
    const html = renderToStaticMarkup(<TurnPhone turn={{ wait: 'ask', refused: false, again: () => {} }} />);
    expect(html).toContain('data-testid="turn-phone"');
    expect(html).toContain('data-testid="turn-again"');
    expect(html).not.toContain('drive-upright');
    expect(html).not.toMatch(/Drive upright/);
  });
});
