// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { codespaceNewUrl, codespaceUrls, parseCodespaceInput, parseCodespaceLink } from '../src/live/codespace';
import { SAMPLE_CART, spawnWords } from '../src/live/sample_cart';
import { CODESPACE_TROUBLE, RunRealRos2Page } from '../src/shell/RunRealRos2';
import { SiteHeader } from '../src/design/SiteHeader';
import { route } from '../src/landing';

const NAME = 'fuzzy-space-train-x7g9q4w5';

describe('V7.2 Run real ROS 2 in a free GitHub Codespace', () => {
  it('opens a Codespace from this repository with GitHub\'s documented quick-create link', () => {
    expect(codespaceNewUrl()).toBe('https://codespaces.new/GauthamCodes/coco-labs?quickstart=1');
  });

  it('reaches the two forwarded ports over wss:// only', () => {
    expect(codespaceUrls({ name: NAME, domain: 'app.github.dev' })).toEqual({
      bridge: `wss://${NAME}-8765.app.github.dev`, gateway: `wss://${NAME}-8766.app.github.dev/ws` });
  });

  it('reads the terminal\'s link: the name from the query, the code from the #fragment only', () => {
    expect(parseCodespaceLink(`?view=play&live=codespace&cs=${NAME}&csd=app.github.dev`, '#code=AB12CD34'))
      .toEqual({ name: NAME, domain: 'app.github.dev', code: 'AB12CD34' });
    expect(parseCodespaceLink(`?live=codespace&cs=${NAME}`, '')?.code).toBe('');
    expect(parseCodespaceLink(`?live=codespace&cs=${NAME}&code=AB12CD34`, '')?.code).toBe('');   // never from the query
    expect(parseCodespaceLink(`?live=codespace&cs=${NAME}&csd=evil.example`, '#code=AB12CD34')).toBeNull();
    expect(parseCodespaceLink('?live=codespace&cs=a.b/c', '')).toBeNull();
    expect(parseCodespaceLink(`?live=hosted&cs=${NAME}`, '')).toBeNull();
    expect(parseCodespaceLink(`?live=codespace&cs=${NAME}`, '#code=short')?.code).toBe('');
  });

  it('accepts a pasted name, forwarded-port URL or the whole link, and nothing else', () => {
    expect(parseCodespaceInput(NAME)?.name).toBe(NAME);
    expect(parseCodespaceInput(`https://${NAME}-8766.app.github.dev/healthz`)?.name).toBe(NAME);
    expect(parseCodespaceInput(`https://gauthamcodes.github.io/coco-labs/?view=play&live=codespace&cs=${NAME}#code=AB12CD34`))
      .toEqual({ name: NAME, domain: 'app.github.dev', code: 'AB12CD34' });
    for (const bad of ['', 'https://evil.example/x', `https://${NAME}-8766.evil.dev`, 'two words']) expect(parseCodespaceInput(bad), bad).toBeNull();
  });

  it('every Run real ROS 2 tap leads to the guide, which has the steps, the facts and the error states', () => {
    expect(renderToStaticMarkup(<SiteHeader here={null} evidence={null} />)).toMatch(/href="[^"]*\?view=ros2"[^>]*>Run real ROS 2</);
    expect(route('?view=ros2', 'arena', null)).toEqual({ app: 'ros2' });
    const html = renderToStaticMarkup(<RunRealRos2Page />);
    expect(html).toMatch(/<a class="cl-btn"[^>]*href="https:\/\/codespaces\.new\/GauthamCodes\/coco-labs\?quickstart=1"[^>]*>Start it on GitHub<\/a>/);
    expect(html).toContain('60 hours on the 2-core machine');
    expect(html).toContain('at most');
    expect(CODESPACE_TROUBLE.length).toBeGreaterThanOrEqual(5);
    for (const t of CODESPACE_TROUBLE) expect(html).toContain(t.when.replace(/"/g, '&quot;'));
    // the facts on the page are the ones quoted from GitHub's docs, with sources
    const doc = readFileSync(new URL('../../docs/v7/CODESPACES.md', import.meta.url), 'utf8');
    for (const f of ['120 hrs compute, 15 GB-month storage', 'By default this period is 30 minutes', 'maximum lifetime of 12 hours',
      'usage is blocked once you use up your quota']) expect(doc).toContain(f);
  });

  it('the sample cart is primitive shapes only and the result is said plainly', () => {
    expect(SAMPLE_CART).not.toMatch(/mesh|plugin|gazebo|filename|:\/\//);
    expect(spawnWords({ ok: true, name: 'visitor_cart', verdict: 'upright', tilt_deg: 1.2, settle_s: 3 }))
      .toBe('The cart is in Gazebo. After 3 seconds it stands upright, tilted by 1.2°.');
    expect(spawnWords({ ok: true, name: 'visitor_my_robot', verdict: 'leaning', tilt_deg: 21, settle_s: 3 })).toBe('“my_robot” is in Gazebo. After 3 seconds it leans by 21°.');
    expect(spawnWords({ ok: true, name: 'visitor_cart_2', verdict: 'upright', tilt_deg: 0, settle_s: 3 })).toBe('The cart is in Gazebo. After 3 seconds it stands upright.');
    expect(spawnWords({ ok: true, name: 'visitor_cart', verdict: 'tipped', tilt_deg: 90, settle_s: 3 })).toMatch(/has tipped over\.$/);
    expect(spawnWords({ ok: true, name: 'visitor_cart', verdict: 'unknown', tilt_deg: null, settle_s: 3 })).toMatch(/did not say how it stands/);
    expect(spawnWords({ ok: false, name: 'visitor_x', detail: 'URDF refused: meshes cannot be spawned here' })).toMatch(/not created: URDF refused/);
  });
  it('a spawn the gateway refuses is said in the spawn box, not left at "Spawning…"', () => {
    const src = readFileSync(new URL('../src/game/PlayGame.tsx', import.meta.url), 'utf8');
    expect(src).toMatch(/onControl: \(raw\) => \{[^}]*if \(\/URDF refused\|spawn\/i\.test\(raw\)\) setSpawnWords\(words\)/);
  });
});
