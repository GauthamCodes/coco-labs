// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9.4: what a page says when something it needs did not come (src/design/Lost.tsx). */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Lost, why } from '../src/design/Lost';

describe('something did not load', () => {
  it('a lost connection has one sentence, whichever browser it is', () => {
    for (const said of [new TypeError('Failed to fetch'), new TypeError('NetworkError when attempting to fetch resource.'), new TypeError('Load failed'), new Error('404'), new Error('HTTP 503'),
      new TypeError('Failed to fetch dynamically imported module: https://example.org/assets/x.js'), 'TypeError: Load failed']) expect(why(said), String(said)).toBe('Check your connection.');
    expect(why(new Error('COCO’s model did not load. Check your connection.'))).toBe('COCO’s model did not load. Check your connection.');
    expect(why(new Error('That world is too large'))).toBe('That world is too large.');
  });

  it('offers to try again where that can help, and only there', () => {
    const lost = renderToStaticMarkup(<Lost error={new TypeError('Failed to fetch')}>The Depot did not load.</Lost>);
    expect(lost).toContain('The Depot did not load. Check your connection.');
    expect(lost).toContain('>Try again</button>');
    expect(renderToStaticMarkup(<Lost>The list did not load.</Lost>)).toContain('>Try again</button>');
    expect(renderToStaticMarkup(<Lost error="There is no recording with this name." />)).not.toContain('<button');
  });
});
