// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: one design. What docs/v9/DESIGN.md promises is worked out from src/design/design.css, and the stylesheets of the
 * V9 pages bring no font, size, colour or corner of their own. V9.2: add a page's folder to PAGES when the page moves.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RACE_COLOURS } from '../src/design/search_race';
import { LicencesPage } from '../src/shell/TrustPages';
import { contrast, deltaE, simulate } from '../src/ui/colour_checks';
import { TOKEN_CSS } from '../src/ui/tokens';
import { LAB_WEB, REPO } from './helpers';

const PAGES = ['src/design', 'src/home', 'src/lesson'];

const read = (path: string) => readFileSync(join(LAB_WEB, path), 'utf-8');
const files = (ending: string) => PAGES.flatMap((folder) => readdirSync(join(LAB_WEB, folder)).filter((f) => f.endsWith(ending)).map((f) => `${folder}/${f}`));
const DESIGN = read('src/design/design.css'), DOC = readFileSync(join(REPO, 'docs/v9/DESIGN.md'), 'utf-8');

/** The names design.css gives its values, and what each comes to. */
const VALUES = new Map([...DESIGN.match(/:root\[data-design='v9'\] \{([^}]*)\}/)![1].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
const value = (name: string): string => { const v = VALUES.get(name)!, other = v.match(/^var\((.+)\)$/); return other ? value(other[1]) : v; };
/** The faces that ship: a weight that is not among them would be a fake one, drawn by the browser. */
const FACES = [...DESIGN.matchAll(/@font-face \{ font-family: '?([^;']+)'?; font-weight: (\d+);[^}]*url\('([^']+)'\)/g)].map(([, family, weight, file]) => ({ family, weight, file }));
const weights = (name: string) => FACES.filter((f) => value(name).replaceAll("'", '').startsWith(f.family + ',')).map((f) => f.weight).join('|');

const hexOf = (rgb: readonly (string | number)[]) => '#' + rgb.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
const COLOURS = new Set([...VALUES.values()].filter((v) => /^#/.test(v)).map((v) => v.toLowerCase()));
/** The old pages' names (src/ui/tokens.ts). design.css keeps them only for the dialogs that every page shares. */
const OLD = new Set([...TOKEN_CSS.matchAll(/(--[\w-]+):/g)].map((m) => m[1]));
/** Names a page sets while it runs, such as how far a slider is. */
const SET = files('.tsx').flatMap((f) => [...read(f).matchAll(/'(--[\w-]+)'/g)].map((m) => m[1]));

const FONT = ['sans', 'sign', 'mono'].map((f) => `(${weights('--' + f)}) var\\(--t\\d\\d\\)/[\\d.]+ var\\(--${f}\\)`).join('|');
const RULES: [property: RegExp, may: RegExp][] = [
  [/^font$/, RegExp(`^(inherit|${FONT})$`)],
  [/^font-family$/, /^(inherit|var\(--(sans|sign|mono)\))$/],
  [/^font-size$/, /^(inherit|var\(--(t\d\d|title)\))$/],
  [/^font-weight$/, RegExp(`^(inherit|${weights('--sans')})$`)],
  [/^border-.+-radius$/, /^(0|var\(--corner\))$/],
  [/^border-radius$/, /^(0|50%|var\(--corner\))$/],   // 50%: a circle is a shape, such as an answer's ring
  // no glow: a shadow may only draw a hard line. No gradients: the one allowed is a slider's done part, two flat colours
  [/-shadow$/, /^(none|(inset )?-?\d+(px)? -?\d+(px)?( 0( \d+px)?)? (transparent|var\([^)]+\)))$/],
  [/^background(-image)?$/, /^(?!.*gradient\()|^linear-gradient\(to right, var\([^)]+\) var\(--done, 0%\), var\([^)]+\) var\(--done, 0%\)\)$/],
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
      || names.some((n) => !(VALUES.has(n) && !OLD.has(n)) && !own.includes(n) && !SET.includes(n)) || words.some((w) => !WORDS.test(w));
  }).map(([, property, written]) => `${property}: ${written.trim()}`);
}

describe('V9 design: what DESIGN.md promises is what design.css does', () => {
  it('the document names the same colours and sizes', () => {
    const named = [...DOC.matchAll(/`(#[\dA-F]{6})`/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(4);
    expect(named.filter((c) => !COLOURS.has(c.toLowerCase()))).toEqual([]);
    const sizes = [...VALUES.keys()].filter((n) => /^--t\d\d$/.test(n));
    expect(DOC).toContain(`- Sizes: ${sizes.map((n) => value(n).replace('px', '')).join(', ')}.`);
    expect(sizes.map(value)).toEqual(sizes.map((n) => n.slice(3) + 'px'));
  });

  it.each([
    ['--ink', '--page', 15.0], ['--quiet', '--page', 6.5], ['--ink', '--orange', 5.8], ['#FFFFFF', '--danger', 5.7], ['--live-ink', '--live', 16.0], ['--live-quiet', '--live', 8.5],
    // a button under the pointer, and pressed
    ['--ink', '--orange-lift', 6.9], ['--ink', '--orange-press', 4.7],
    // the shared dialogs, which still use the old names
    ['--fg', '--panel', 16.3], ['--muted', '--panel2', 5.9], ['--error-fg', '--error-bg', 8.0],
  ])('text: %s on %s is easy to read (%f:1; WCAG AA asks for 4.5)', (text, on, ratio) => {
    const seen = contrast(text.startsWith('#') ? text : value(text), value(on));
    expect(seen).toBeGreaterThanOrEqual(4.5);
    expect(Number(seen.toFixed(1))).toBe(ratio);
  });

  it('the edges of buttons and fields can be seen (3:1), and orange is not text on the pale page', () => {
    expect(contrast(value('--quiet'), value('--page'))).toBeGreaterThanOrEqual(3);
    expect(contrast(value('--live-edge'), value('--live'))).toBeGreaterThanOrEqual(3);
    const orange = contrast(value('--orange'), value('--page')).toFixed(1);
    expect(DOC).toContain(`Never as text on the pale page (${orange}:1)`);
    for (const file of files('.css')) expect(read(file), file).not.toMatch(/[{;]\s*color: var\(--orange/);
  });

  it('the colours of a replayed search stay apart for people who are colour-blind', () => {
    const { free, blocked, checked, now, path } = RACE_COLOURS, shown = [hexOf(free), hexOf(blocked), hexOf(checked), hexOf(now), path];
    for (const kind of ['deuteranopia', 'protanopia'] as const) shown.forEach((a, i) => shown.slice(i + 1).forEach((b) => {
      expect(deltaE(simulate(a, kind), simulate(b, kind)), `${a} and ${b}, ${kind}`).toBeGreaterThanOrEqual(10);   // the old pages' bar (night_shift.test.ts)
    }));
  });
});

describe('V9 design: the typefaces', () => {
  it('the faces the pages load are the ones with a recorded source, checksum and licence', () => {
    const assets: { package?: string; files: { path: string }[]; licence_path: string }[] = JSON.parse(readFileSync(join(REPO, 'docs/v2/DESIGN_ASSETS.json'), 'utf-8')).assets;
    const packages = [...new Set(FACES.map((f) => f.file.split('/files/')[0]))], recorded = assets.filter((a) => packages.includes(a.package!));
    expect(packages).toEqual(['@fontsource/barlow', '@fontsource/barlow-condensed', '@fontsource/ibm-plex-mono']);
    expect(recorded.flatMap((a) => a.files.map((f) => f.path.replace('lab_web/node_modules/', ''))).sort()).toEqual(FACES.map((f) => f.file).sort());
    for (const { licence_path } of recorded) expect(readFileSync(join(REPO, licence_path), 'utf-8')).toContain('This Font Software is licensed under the SIL Open Font License, Version 1.1.');
  });

  it('every licence text the site carries is linked from the licences page', () => {
    const page = renderToStaticMarkup(createElement(LicencesPage));
    expect([...page.matchAll(/licenses\/([\w-]+\.txt)"/g)].map((m) => m[1]).sort()).toEqual(readdirSync(join(LAB_WEB, 'public/licenses')).sort());
  });
});

describe('V9 design: no page has a font, size, colour or corner of its own', () => {
  /** Data, not decoration: the floor, the squares checked, being checked, near a wall and too tight. v9_search_race.test.ts holds them to what the replay draws. */
  const DATA: Record<string, string[]> = { 'src/design/search_race.css': ['#1c2329', '#325291', '#f2c230', '#313c45', '#606f79', '#c6cfd4'] };

  it.each(files('.css'))('%s', (file) => { expect(strangers(read(file), DATA[file])).toEqual([]); });

  it('and no component carries a colour of its own', () => {
    expect(files('.tsx').filter((file) => /#[\da-f]{6}\b|\brgba?\(/i.test(read(file)))).toEqual([]);
  });

  it('the check sees each kind of stranger', () => {
    const strange = ['font-family: Inter', 'font: 700 var(--t16)/1 var(--sans)', 'font: 500 var(--t40)/1 var(--sign)', 'font: 500 15px/1 var(--sans)', 'font-size: 15px', 'font-size: 1.1em', 'font-weight: 700',
      'color: #fff', 'color: white', 'border: 1px solid grey', 'background: rgb(0 0 0 / .5)', 'fill: hsl(20 80% 50%)', 'color: var(--panel2)', 'color: var(--compute-path)', 'border-radius: 12px', 'border-top-left-radius: 50%',
      'box-shadow: 0 0 12px var(--orange)', 'box-shadow: 0 2px 8px 0 var(--ink)', 'background: linear-gradient(to right, var(--orange), var(--page))'];
    const fine = ['font: 600 var(--t18)/1.1 var(--sans)', 'font: inherit', 'font-size: var(--t14) !important', 'color: var(--quiet)', 'color: #14191d', 'background: rgb(20 25 29 / .08)', 'border: 1px solid var(--rule)', 'border: 0',
      'border-radius: var(--corner)', 'border-radius: 50%', 'box-shadow: inset 0 -3px var(--ink)', 'box-shadow: inset 0 0 0 1px var(--ink)', 'padding: 0 26px', 'transition: opacity .3s'];
    expect(strangers(`@media (max-width: 760px) { .a:hover { ${strange.join('; ')}; } }`)).toEqual(strange);
    expect(strangers(`.a { ${fine.join('; ')} }`)).toEqual([]);
  });
});
