// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1, the seventh look at shared links: a link that was cut, changed or names something COCO Lab does not have says so,
 * in the site's own words, and opens on what is there; it never shows a made-up route, a raw decoder message or nothing at all.
 * A link that was valid still opens exactly what it opened before.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { urlRun } from '../src/compare/useCompare';
import { BROKEN_LINK } from '../src/design/Lost';
import { fleetLink } from '../src/fleet/FleetApp';
import { fleetSpec } from '../src/fleet/fleet_model';
import { CODE_LINK_CUT, codeFragment, isRouteIndex, LINK_LIMIT, MAX_JSON, readCodeFragment } from '../src/studio/codelink';
import { fitRoute, linkRoutes, ROUTE_GONE, SET_ELSE, SET_GONE } from '../src/studio/StudioTab';
import { setName } from '../src/workbench/sets';
import { TABS } from '../src/workbench/tabs';
import { researchPage } from '../src/workbench/WorkbenchApp';
import { LAB_WEB } from './helpers';

const src = (...p: string[]) => readFileSync(join(LAB_WEB, 'src', ...p), 'utf-8').replace(/\s+/g, ' ');
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function deflated(json: unknown): Promise<string> {
  const z = new Uint8Array(await new Response(new Blob([new TextEncoder().encode(JSON.stringify(json))]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let s = '';
  for (let i = 0; i < z.length; i += 0x8000) s += String.fromCharCode(...z.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('Algorithm Studio: code links', () => {
  it('K1: a route is a whole number from 0; a link to route 10000 of 50, -4 or 1e300 opens route 1 and says why', async () => {
    for (const ok of [0, 7, 49]) expect(isRouteIndex(ok)).toBe(true);
    for (const bad of [-4, 1e300, 2.5, Number.NaN, Infinity, '3', null]) expect(isRouteIndex(bad)).toBe(false);
    // a valid link decodes as it did
    const frag = await codeFragment({ code: 'x = 1\n', file: 'mine.py', suite: 'depot-nav-100', index: 7 });
    expect(await readCodeFragment(`#${frag}`)).toMatchObject({ suite: 'depot-nav-100', index: 7 });
    expect(linkRoutes('depot-nav-100', 7, 'planning', 'arena-nav-50')).toEqual({ suite: 'depot-nav-100', index: 7, asked: 7 });
    expect(fitRoute(7, 100, 7, setName('depot-nav-100'))).toBeNull();
    // out of the set, once the set has come
    expect(fitRoute(9999, 50, 9999, setName('arena-nav-50'))).toEqual({ index: 0, error: ROUTE_GONE(setName('arena-nav-50'), 50) });
    expect(ROUTE_GONE(setName('arena-nav-50'), 50)).toMatch(/names a route that doesn’t exist: “.+” has 50 routes\. It opened on route 1\./);
    // a draft saved with another set is put right without a word
    expect(fitRoute(80, 50, null, 'x')).toEqual({ index: 0 });
    // below 0, or not a whole number, at once
    for (const bad of [-4, 1e300, Number.NaN]) {
      const to = linkRoutes('arena-nav-50', bad, 'planning', 'arena-nav-50');
      expect(to).toEqual({ suite: 'arena-nav-50', index: 0, error: ROUTE_GONE(setName('arena-nav-50'), 50) });
    }
    const big = await codeFragment({ code: 'x', file: 'a.py', index: 1e300 });
    expect((await readCodeFragment(`#${big}`))!.index).toBe(1e300);   // decoded as written; the page refuses it
    const page = src('studio', 'StudioTab.tsx');
    expect(page).toContain('isRouteIndex((v as Draft).index)');   // a saved draft with such an index is not read back
    expect(page).toMatch(/follow\(linkRoutes\(s, sc === null \? 0 : \/\^\\d\+\$\/\.test\(sc\) \? Number\(sc\) : NaN/);   // ?entry=&scenario=
    expect(page).toContain('fitRoute(index, suite.scenarios.length, askedRoute.current, setName(suiteId))');
  });

  it('K2: a set of routes COCO Lab does not have, or one for another kind of code, keeps the page\'s own set and says so', () => {
    expect(linkRoutes('no-such-set', 3, 'planning', 'arena-nav-50')).toEqual({ index: 0, error: SET_GONE });
    expect(SET_GONE).toBe('This link names a set of routes COCO Lab doesn’t have.');
    expect(linkRoutes('depot-narrow-30', 3, 'localisation', 'arena-nav-50')).toEqual({ index: 0, error: SET_ELSE });
    expect(linkRoutes('colour-fetch-4', 1, 'planning', 'arena-nav-50')).toEqual({ index: 0, error: SET_ELSE });
    // code of no known kind: the set is taken as before
    expect(linkRoutes('depot-narrow-30', 3, null, 'arena-nav-50')).toEqual({ suite: 'depot-narrow-30', index: 3, asked: 3 });
    expect(linkRoutes(undefined, undefined, 'planning', 'arena-nav-50')).toEqual({ suite: undefined });
    expect(src('studio', 'StudioTab.tsx')).not.toMatch(/setSuiteId\(l\.suite\)|setSuiteId\(s\);/);
  });

  it('K5: a cut or changed code link says one fixed sentence, never an empty or a decoder\'s message', async () => {
    const frag = await codeFragment({ code: 'def plan(world):\n    return []\n', file: 'p.py' });
    for (const cut of ['#code=AAAA', `#${frag.slice(0, -6)}`, `#code=${'A'.repeat(10)}`, `#${frag.slice(0, 9)}`, `#code=${await deflated(null)}`.slice(0, -1)]) {
      await expect(readCodeFragment(cut), cut).rejects.toThrow(CODE_LINK_CUT);
    }
    expect(CODE_LINK_CUT).toBe('This code link is damaged or was cut. Copy the whole link.');
    await expect(readCodeFragment(`#code=${await deflated(null)}`)).rejects.toThrow('This code link is not one COCO Lab can read.');
    // the level link's page says its own fixed words, not String(error)
    const game = src('game', 'GameApp.tsx');
    expect(game).not.toContain('String(e)');
    expect(game).not.toContain('<small>{error}</small>');
  });

  it('K6: a code link opens into at most MAX_JSON bytes; a deflate bomb is refused as it inflates', async () => {
    const bomb = await deflated({ v: 1, code: 'a'.repeat(30_000_000), file: 'a.py' });
    expect(bomb.length).toBeLessThan(LINK_LIMIT);
    await expect(readCodeFragment(`#code=${bomb}`)).rejects.toThrow('This link is longer than COCO Lab accepts.');
    // a large but real file still goes both ways
    const code = Array.from({ length: 4000 }, (_, i) => `x_${i} = ${i} * 3  # line ${i}`).join('\n');
    const frag = await codeFragment({ code, file: 'big.py' });
    expect((await readCodeFragment(`#${frag}`))!.code).toBe(code);
    await expect(codeFragment({ code: 'a'.repeat(MAX_JSON + 1), file: 'a.py' })).rejects.toThrow(/Download the \.py/);
  });
});

describe('Compare and Fleet: a run of an experiment in the link', () => {
  const spec = { schema: 'coco.experiment.v1', family: 'planning' /* (a family that an experiment can have: the link's reader looks at it) */, world: 'coco_arena_v1', algorithms: [{ name: 'astar' }], scenarios: { kind: 'suite', id: 'arena-nav-50' } };
  it('K3: a cut #xexp or a bad xrun says BROKEN_LINK before Compare opens its own comparison', () => {
    expect(urlRun('?view=compare', '')).toBeNull();
    expect(urlRun('?view=compare&xrun=3&t=40', `#xexp=${b64(JSON.stringify(spec))}`)).toEqual({ spec, index: 3, tick: 40 });
    for (const [q, h] of [['?xrun=3', `#xexp=${b64(JSON.stringify(spec)).slice(0, -5)}`], ['?xrun=-1', `#xexp=${b64(JSON.stringify(spec))}`], ['?xrun=abc', `#xexp=${b64(JSON.stringify(spec))}`],
      ['?xrun=', `#xexp=${b64(JSON.stringify(spec))}`], ['?xrun=3', ''], ['', `#xexp=${b64(JSON.stringify(spec))}`], ['?xrun=3', `#xexp=${b64(JSON.stringify({ ...spec, schema: 'x' }))}`]]) {
      expect(urlRun(q, h), `${q} ${h.slice(0, 20)}`).toBe('broken');
    }
    expect(src('compare', 'useCompare.ts')).toContain('if (broken) setError(BROKEN_LINK);');
  });

  it('K4: a fleet run link goes through the bounded decoder; xrun is a whole number from 0, the spec a coco.experiment.v1 fleet', () => {
    const fleet = fleetSpec(['cbs']), x = `#xexp=${b64(JSON.stringify(fleet))}`;
    expect(fleetLink('?view=workbench&tab=fleet', '')).toBeNull();
    expect(fleetLink('?view=workbench&tab=fleet&xrun=12', x)).toEqual({ spec: fleet, run: 12 });
    for (const [q, h] of [['?xrun=-1', x], ['?xrun=abc', x], ['?xrun=1.5', x], ['?xrun=12', x.slice(0, -7)], ['?xrun=12', ''], ['', x], ['?xrun=1', `#xexp=${b64(JSON.stringify({ ...fleet, schema: 'nope' }))}`],
      ['?xrun=1', `#xexp=${b64(JSON.stringify(spec))}`], ['?xrun=1', `#xexp=${'A'.repeat(200_000)}`]]) {
      expect(fleetLink(q, h), `${q} ${h.slice(0, 20)}`).toBe('broken');
    }
    const page = src('fleet', 'FleetApp.tsx');
    expect(page).toContain("{asked === 'broken' && <Lost error={BROKEN_LINK} />}");
    expect(page).toContain('NO_SUCH_RUN.test(wrong(e)) ? BROKEN_LINK');
    expect(page).toContain('fragmentSpec(m[1])');
    // the worker refuses a run the experiment does not have, as its diagnosis op does
    const glue = readFileSync(join(LAB_WEB, 'src', 'arena', 'arena_glue.py'), 'utf-8');
    const replay = glue.slice(glue.indexOf("if op == 'fleet_replay':"), glue.indexOf("if op == 'fleet_free_init':"));
    expect(replay).toMatch(/if type\(index\) is not int or not 0 <= index < len\(p\['runs'\]\):\s+raise ValueError\('Invalid run index'\)/);
    expect(BROKEN_LINK).toMatch(/^We cannot read this link\./);
  });
});

describe('Research', () => {
  it('K7: &tab=compare, recordings or inside go to the page of their own, with what else the address carries', () => {
    for (const id of ['compare', 'recordings', 'inside'] as const) {
      const href = TABS.find((t) => t.id === id)!.href;
      expect(researchPage(new URLSearchParams(`view=workbench&tab=${id}`))).toEqual({ page: 'elsewhere', href });
    }
    expect(researchPage(new URLSearchParams('view=workbench&tab=compare&world=depot&xrun=2'), '#xexp=abc')).toEqual({ page: 'elsewhere', href: '?view=compare&world=depot&xrun=2#xexp=abc' });
    // the others are as they were
    expect(researchPage(new URLSearchParams('view=workbench&tab=studio'))).toEqual({ page: 'tool', tab: 'studio' });
    expect(researchPage(new URLSearchParams('view=fleet'))).toEqual({ page: 'tool', tab: 'fleet' });
    expect(researchPage(new URLSearchParams('view=workbench'))).toEqual({ page: 'home' });
    expect(src('workbench', 'WorkbenchApp.tsx')).toContain('if (away) window.location.replace(away);');
  });
});
