// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * One design. What docs/v10/DESIGN.md promises is worked out from src/design/design.css, and no stylesheet or component of
 * the site brings a font, size, colour or corner of its own. tools/v9/one_design.mjs looks at the pages themselves.
 * (Until V10 this was v9_design.test.ts, for the light pages; every check of that file is still here, with the new values.)
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DARK } from '../src/design/brush';
import { Licences } from '../src/pages/Small';
import { contrast, deltaE, simulate } from '../src/ui/colour_checks';
import { LAB_WEB, REPO } from './helpers';

const read = (path: string) => readFileSync(join(LAB_WEB, path), 'utf-8');
const files = (ending: string) => (readdirSync(join(LAB_WEB, 'src'), { recursive: true }) as string[]).filter((f) => f.endsWith(ending)).map((f) => `src/${f}`).sort();
const DESIGN = read('src/design/design.css'), DOC = readFileSync(join(REPO, 'docs/v10/DESIGN.md'), 'utf-8');

/** The names design.css gives its values, and what each comes to. */
const VALUES = new Map([...DESIGN.match(/:root \{([^}]*)\}/)![1].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
const value = (name: string): string => { const v = VALUES.get(name)!, other = v.match(/^var\((.+)\)$/); return other ? value(other[1]) : v; };
/** The faces that ship: a weight that is not among them would be a fake one, drawn by the browser. */
const FACES = [...DESIGN.matchAll(/@font-face \{ font-family: '?([^;']+)'?; font-weight: (\d+);[^}]*url\('([^']+)'\)/g)].map(([, family, weight, file]) => ({ family, weight, file }));
const weights = (name: string) => FACES.filter((f) => value(name).replaceAll("'", '').startsWith(f.family + ',')).map((f) => f.weight).join('|');

const hexOf = (rgb: readonly (string | number)[]) => '#' + rgb.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
const COLOURS = new Set([...VALUES.values()].filter((v) => /^#/.test(v)).map((v) => v.toLowerCase()));
/** Names a page sets while it runs, such as how far a slider is. */
const SET = files('.tsx').flatMap((f) => [...read(f).matchAll(/'(--[\w-]+)'/g)].map((m) => m[1]));

// text has four sizes. A heading has one of the shared ones, or on a picture one that grows with the window: never under 28 px, never over 156
const TEXT = 'var\\(--t\\d\\d\\)', HEAD = 'var\\(--(h1|h2|h3|num|hero|name|speed)\\)|clamp\\((2[89]|[3-9]\\d)px, [\\d.]+v[wh], ([3-9]\\d|1[0-4]\\d|15[0-6])px\\)';
const FONT = [['sans', TEXT], ['mono', TEXT], ['sign', `(${TEXT}|${HEAD})`]].map(([f, size]) => `(${weights('--' + f)}) ${size}/[\\d.]+ var\\(--${f}\\)`).join('|');
const RULES: [property: RegExp, may: RegExp][] = [
  [/^font$/, RegExp(`^(inherit|${FONT})$`)],
  [/^font-family$/, /^(inherit|var\(--(sans|sign|mono)\))$/],
  [/^font-size$/, RegExp(`^(inherit|${TEXT}|${HEAD})$`)],
  [/^font-weight$/, RegExp(`^(inherit|${weights('--sans')})$`)],
  [/^border-.+-radius$/, /^(0|var\(--corner\))$/],
  [/^border-radius$/, /^(0|50%|var\(--corner\)|((0|var\(--corner\)) ?){4})$/],   // 50%: a circle is a shape, such as an answer's ring
  // no glow: a shadow draws a hard line, or, round words that lie on a moving picture, the dark of the page
  [/^box-shadow$/, /^(none|(inset )?-?\d+(px)? -?\d+(px)?( 0( \d+px)?)? (transparent|var\([^)]+\)))$/],
  [/^text-shadow$/, /^(none|0 0 \d+px var\(--bg\)(, 0 0 \d+px var\(--bg\))*)$/],
  // no gradient as decoration. A slider has its done part in one; on a picture, one that only darkens it holds the words
  [/^background(-image)?$/, /^(?!.*gradient\()|^linear-gradient\(to right, var\([^)]+\) var\(--done, 0%\), var\([^)]+\) var\(--done, 0%\)\)$|^linear-gradient\((\d+deg, )?((rgb\(5 8 12 \/ [\d.]+\)|transparent)( \d+%)?(, )?)+\)$/],
];
const COLOURED = /^(color|background(-color)?|border(-(top|right|bottom|left))?(-color)?|outline(-color)?|fill|stroke|(box|text)-shadow|(accent|caret)-color)$/;
const WORDS = /^(none|transparent|currentcolor|inherit|solid|dotted|inset)$/i;

/** Every declaration in a stylesheet whose font, size, colour or corner is not one of design.css's. */
function strangers(css: string, alsoColours: readonly string[] = []): string[] {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@font-face \{[^}]*\}/g, '');
  const own = [...rules.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]);
  return [...rules.matchAll(/([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)].filter(([, property, written]) => {
    const v = written.replace(/\s*!important/, '').trim();
    const colours = [...v.matchAll(/#[\da-f]{3,8}\b/gi)].map((m) => m[0].toLowerCase()).concat([...v.matchAll(/\brgba?\(([^)]*)\)/g)].map((m) => hexOf(m[1].match(/[\d.]+/g) ?? [])));
    const names = [...v.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]);
    const words = COLOURED.test(property) ? v.replace(/[\w-]+\([^()]*(\([^()]*\)[^()]*)*\)/g, '').match(/(?<![\w#-])[a-z][a-z-]*/gi) ?? [] : [];
    return RULES.some(([rule, may]) => rule.test(property) && !may.test(v))
      || colours.some((c) => !COLOURS.has(c) && !alsoColours.includes(c)) || /\b(hsl|hwb|lab|lch|oklab|oklch|color|color-mix)a?\(/.test(v)
      || names.some((n) => !VALUES.has(n) && !own.includes(n) && !SET.includes(n)) || words.some((w) => !WORDS.test(w));
  }).map(([, property, written]) => `${property}: ${written.trim()}`);
}

describe('V10 design: what DESIGN.md promises is what design.css does', () => {
  it('the document names the same colours and sizes', () => {
    const named = [...DOC.matchAll(/`(#[\dA-F]{6})`/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(7);
    expect(named.filter((c) => !COLOURS.has(c.toLowerCase()))).toEqual([]);
    const sizes = [...VALUES.keys()].filter((n) => /^--t\d\d$/.test(n));
    expect(DOC).toContain(`Text has ${sizes.length} sizes: ${sizes.map((n) => value(n).replace('px', '')).join(', ')}.`);
    expect(sizes.map(value)).toEqual(sizes.map((n) => n.slice(3) + 'px'));
    expect(Math.min(...sizes.map((n) => parseInt(value(n), 10))), 'nothing below 16 px').toBe(16);
  });

  it('is dark on every page, and tells the browser so', () => {
    const light = (c: string) => contrast(c, '#000000');   // 1 is black, 21 white
    for (const name of ['--page', '--board', '--panel', '--inset', '--live', '--floor', '--stage']) expect(light(value(name)), name).toBeLessThan(1.4);
    expect(DESIGN).toMatch(/color-scheme: dark;/);
    expect(DESIGN).not.toMatch(/prefers-color-scheme|data-theme/);
    for (const page of ['index.html', 'public/manifest.webmanifest']) expect(read(page).toUpperCase(), page).toContain(value('--bg'));
  });

  it.each([
    ['--text', '--bg', 18.3], ['--read', '--bg', 14.0], ['--soft', '--bg', 9.0], ['--text', '--board', 16.6], ['--soft', '--board', 8.2], ['--read', '--board', 12.7],
    // the main button, under the pointer, and pressed; STOP
    ['--on-go', '--go', 7.4], ['--on-go', '--go-lift', 8.8], ['--on-go', '--go-press', 5.9], ['#FFFFFF', '--stop-red', 4.7],
    // the number of a chapter, the page one is on, and code and what went wrong, in a field and beside it
    ['--go', '--bg', 7.7], ['--blue', '--board', 8.3], ['--quoted', '--board', 10.5], ['--danger', '--bg', 9.1], ['--wrong-ink', '--wrong', 9.8], ['--live-wrong', '--bg', 9.1],
  ])('text: %s on %s is easy to read (%f:1; WCAG AA asks for 4.5)', (text, on, ratio) => {
    const seen = contrast(text.startsWith('#') ? text : value(text), value(on));
    expect(seen).toBeGreaterThanOrEqual(4.5);
    expect(Number(seen.toFixed(1))).toBe(ratio);
  });

  it('the edges of buttons and fields can be seen (3:1), and what is only a thin mark is never text', () => {
    expect(contrast(value('--quiet'), value('--page'))).toBeGreaterThanOrEqual(3);
    expect(contrast(value('--live-edge'), value('--live'))).toBeGreaterThanOrEqual(3);
    for (const file of files('.css')) expect(read(file), file).not.toMatch(/[{;]\s*color: var\(--(faint|live-edge|line|rule|live-rule)\)/);
  });

  it('the colours of a replayed search stay apart for people who are colour-blind', () => {
    const { free, blocked, checked, now, path } = DARK, shown = [hexOf(free), hexOf(blocked), hexOf(checked), hexOf(now), path];   // (where a square has a value it has the scale instead, and a legend: turbo.ts)
    for (const kind of ['deuteranopia', 'protanopia'] as const) shown.forEach((a, i) => shown.slice(i + 1).forEach((b) => {
      expect(deltaE(simulate(a, kind), simulate(b, kind)), `${a} and ${b}, ${kind}`).toBeGreaterThanOrEqual(10);   // a check of the design, not a test with people
    }));
  });
});

describe('V10 design: the typefaces', () => {
  it('the faces the pages load are the ones with a recorded source, checksum and licence', () => {
    const assets: { package?: string; files: { path: string }[]; licence_path: string }[] = JSON.parse(readFileSync(join(REPO, 'docs/v2/DESIGN_ASSETS.json'), 'utf-8')).assets;
    const packages = [...new Set(FACES.map((f) => f.file.split('/files/')[0]))], recorded = assets.filter((a) => packages.includes(a.package!));
    expect(packages).toEqual(['@fontsource/barlow', '@fontsource/barlow-condensed', '@fontsource/ibm-plex-mono']);
    expect(recorded.flatMap((a) => a.files.map((f) => f.path.replace('lab_web/node_modules/', ''))).sort()).toEqual(FACES.map((f) => f.file).sort());
    for (const { licence_path } of recorded) expect(readFileSync(join(REPO, licence_path), 'utf-8')).toContain('This Font Software is licensed under the SIL Open Font License, Version 1.1.');
  });

  it('every licence text the site carries is linked from the licences page', () => {
    const page = renderToStaticMarkup(createElement(Licences));
    expect([...new Set([...page.matchAll(/licenses\/([\w-]+\.txt)"/g)].map((m) => m[1]))].sort()).toEqual(readdirSync(join(LAB_WEB, 'public/licenses')).sort());
  });
});

describe('V10 design: every stylesheet lies in a layer', () => {
  it.each(files('.css'))('%s', (file) => {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@font-face \{[^}]*\}/g, '').replace(/@layer base, parts, pages;/, '').trim();
    let depth = 0; const outside: string[] = [];
    for (const part of css.split(/([{}])/)) { if (part === '{') depth++; else if (part === '}') depth--; else if (depth === 0 && part.trim()) outside.push(part.trim()); }
    expect(depth).toBe(0);
    expect(outside.length).toBeGreaterThan(0);
    expect(outside.filter((o) => !/^@layer (base|parts|pages)$/.test(o))).toEqual([]);
  });
});

describe('V10 design: no page has a font, size, colour or corner of its own', () => {
  /** Colours that are the thing's own: the rods COCO fetches, the layers of a robot's file as the 3D view draws them, white paper in a printer. */
  const DATA: Record<string, string[]> = {
    'src/drive/drive.css': ['#a78bfa', '#e0402f', '#2fae4a', '#2f7dff', '#e9bc2b'],   // the second COCO's way (day_view.ts), and the four rods
    'src/urdf/studio.css': ['#5ea8f5', '#c3a6ff', '#ffd166'],
    'src/workbench/pages.css': ['#fff'],
    'src/design/replay.css': ['#ffffff', '#e2eefa'],   // a path over coloured squares, and the squares that are checked now (brush.ts, search_race.ts)
  };
  /** The other simulators' own looks: RViz's default colours, in the Studio. */
  const THEIRS: Record<string, RegExp> = { 'src/studio/StudioView.tsx': /const RVIZ\b[\s\S]*?\};|const RVIZ_GRID.*/g };

  /** Gautham, 2026-12-29: Drive's controls have the G1 game look again, with rounded glass panels over the world. Only there */
  const ROUND = ['src/drive/drive.css'];
  it.each(files('.css'))('%s', (file) => { expect(strangers(ROUND.includes(file) ? read(file).replaceAll('var(--round)', 'var(--corner)') : read(file), DATA[file])).toEqual([]); });
  it('only Drive rounds its corners', () => {
    expect(files('.css').filter((f) => f !== 'src/design/design.css' && !ROUND.includes(f) && read(f).includes('--round'))).toEqual([]);
    expect(files('.tsx').filter((f) => read(f).includes('--round'))).toEqual([]);
  });

  it('and no component carries a colour of its own', () => {
    const left = files('.tsx').flatMap((file) => [...read(file).replace(THEIRS[file] ?? /$^/, '').matchAll(/.*(?:#[\da-f]{6}\b|\brgba?\(\d).*/gi)].map((m) => `${file}: ${m[0].trim().slice(0, 120)}`));
    expect(left).toEqual([]);
  });

  it('the check sees each kind of stranger', () => {
    const strange = ['font-family: Inter', 'font: 700 var(--t16)/1 var(--sans)', 'font: 500 var(--t40)/1 var(--sign)', 'font: 500 15px/1 var(--sans)', 'font-size: 15px', 'font-size: 1.1em', 'font-weight: 700',
      'font: 600 44px/1 var(--sign)', 'font-size: clamp(12px, 2vw, 40px)', 'font-size: clamp(40px, 9vw, 220px)', 'color: #fff', 'color: white', 'border: 1px solid grey', 'background: rgb(0 0 0 / .5)', 'fill: hsl(20 80% 50%)', 'color: var(--accent)', 'color: var(--compute-path)', 'border-radius: 12px', 'border-top-left-radius: 50%',
      'box-shadow: 0 0 12px var(--orange)', 'box-shadow: 0 2px 8px 0 var(--ink)', 'background: linear-gradient(to right, var(--orange), var(--page))', 'background: linear-gradient(80deg, rgb(5 8 12 / .9), #2F7DFF)', 'text-shadow: 0 0 8px var(--go)'];
    const fine = ['font: 600 var(--t19)/1.1 var(--sans)', 'font: inherit', 'font-size: var(--t16) !important', 'font: 600 var(--h2)/1 var(--sign)', 'font-size: clamp(44px, 6vw, 104px)', 'color: var(--quiet)', 'color: #05080c', 'background: rgb(5 8 12 / .08)', 'text-shadow: 0 0 12px var(--bg), 0 0 4px var(--bg)', 'background: linear-gradient(80deg, rgb(5 8 12 / .9), rgb(5 8 12 / .35) 48%, transparent 70%)', 'border: 1px solid var(--rule)', 'border: 0',
      'border-radius: var(--corner)', 'border-radius: 50%', 'box-shadow: inset 0 -3px var(--ink)', 'box-shadow: inset 0 0 0 1px var(--ink)', 'padding: 0 26px', 'transition: opacity .3s'];
    expect(strangers(`@media (max-width: 760px) { .a:hover { ${strange.join('; ')}; } }`)).toEqual(strange);
    expect(strangers(`.a { ${fine.join('; ')} }`)).toEqual([]);
  });
});
