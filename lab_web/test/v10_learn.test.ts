// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the contents of Learn: fourteen chapters in five parts and in order, each with a picture of its own subject. What a picture's colours stand for is written
 * under it, with the numbers of the data it was made from (tools/v10/moments.json, written by the model with the picture).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FAR, NEAR, TICKS } from '../src/design/turbo';
import { CHAPTERS, type ChapterId } from '../src/lesson/chapters';
import Contents, { GROUPS } from '../src/lesson/Contents';
import { OPENING } from '../src/lesson/opening';
import { LAB_WEB } from './helpers';

const html = renderToStaticMarkup(h(Contents)), scales: Record<string, { scale: [number, number]; guesses?: number; prior?: number[]; order?: number[] }> = JSON.parse(readFileSync(join(LAB_WEB, 'tools/v10/moments.json'), 'utf-8'));
const words = (x: string) => x.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ').trim();
/** each chapter's moment; the laser's and the frames' colours are the laser's own scale */
const MOMENT: Partial<Record<ChapterId, string>> = { 'two-wheels': 'wheels', 'chicken-and-egg': 'mapping', 'drift-and-kidnap': 'guesses', 'astar-vs-dijkstra': 'search', 'why-paths-keep-distance': 'cost', 'what-controllers-optimise': 'follow', 'replan-or-repair': 'blocked', 'stop-wins': 'moving', 'which-bay-first': 'bays', grasping: 'picking', fleet: 'aisle', 'read-a-recording': 'stuck' };

describe('V10: the contents of Learn', () => {
  it('are fourteen chapters in five parts, in order, each one link with its picture, number, title and line', () => {
    expect(GROUPS.map((g) => g.of.length)).toEqual([2, 2, 5, 3, 2]);
    const cards = [...html.matchAll(/<li><a href="[^"]*\?view=learn&amp;lesson=([\w-]+)"[^>]*>(.*?)<\/a><\/li>/gs)];
    expect(cards.map((c) => c[1])).toEqual(CHAPTERS.map((c) => c.id));
    cards.forEach(([, id, card], k) => {
      expect(words(card.match(/<h3>.*?<\/h3>/s)![0])).toBe(`${k + 1} ${CHAPTERS[k].title}`);
      expect(words(card)).toContain(CHAPTERS[k].line);
      expect(card).toMatch(/ alt="[^"]{60,}"/);
      for (const file of [`${id}.avif`, `${id}.webp`, `${id}-s.avif`, `${id}-s.webp`]) expect(existsSync(join(LAB_WEB, 'public/learn', file)), file).toBe(true);
    });
  });
  it('and one thing to do first', () => {
    expect(html.match(/class="cl-go"/g)).toHaveLength(1);
    expect(words(html)).toMatch(/How a robot finds its way Fourteen short chapters\. .* Start with chapter 1/);
  });
});

describe('V10: what the colours of a picture stand for', () => {
  const number = (text: string) => Number(/[\d.,]+/.exec(text)?.[0].replace(',', ''));
  it('each scale’s ends are those of its data', () => {
    for (const [id, name] of Object.entries(MOMENT) as [ChapterId, string][]) {
      const { from, to } = OPENING[id], [low, high] = scales[name].scale, close = (text: string, value: number) => expect(Math.abs(number(text) - value), `${id}: ${text} is ${value}`).toBeLessThanOrEqual(text.includes('.') ? 0.0501 : 0.5);
      if (id === 'replan-or-repair') expect([from, to]).toEqual(['first', `${high.toLocaleString('en-US')}th`]);
      else if (id === 'fleet') expect([from, to, high]).toEqual(['first move', 'tenth', 10]);
      else if (id === 'which-bay-first') expect([from, to]).toEqual(['0 %', `${100 * high} %`]);
      else if (id === 'stop-wins') expect([from, to]).toEqual([`in ${low} s`, 'now']);
      else { close(from, low); close(to, high); }
    }
    for (const id of ['laser', 'topics-and-frames'] as const) expect([OPENING[id].from, ...OPENING[id].between!.map((b) => b.name), OPENING[id].to]).toEqual(TICKS.map(({ m }) => `${m} m`));
    for (const id of ['laser', 'topics-and-frames'] as const) OPENING[id].between!.forEach((b, k) => expect(b.at).toBeCloseTo(TICKS[k + 1].at, 3));
    expect([FAR, NEAR]).toEqual([5, 1]);
  });
  it('and what stands between them is where it says', () => {
    for (const [id, name] of Object.entries(MOMENT) as [ChapterId, string][]) for (const b of OPENING[id].between ?? []) {
      const [low, high] = scales[name].scale, k = name === 'bays' ? 100 : 1;
      expect(low * k + (high * k - low * k) * b.at, `${id}: ${b.name}`).toBeCloseTo(number(b.name), 0);
      expect(Math.abs(low * k + (high * k - low * k) * b.at - number(b.name)) / Math.abs(high * k - low * k), `${id}: ${b.name}`).toBeLessThan(0.02);
    }
  });
  it('the top of the page: four hundred guesses, and how well the worst of them fits', () => {
    expect(scales.book.guesses).toBe(400);
    expect(html).toContain('Four hundred small arrows');
    expect(words(html)).toMatch(/How well a guess fits, the best being 1 0\.3 0\.6 1/);
    expect(scales.book.scale[0]).toBeCloseTo(0.3, 1);
    expect(OPENING['drift-and-kidnap'].alt).toMatch(/^COCO between two racks\. Four hundred /);
    expect(scales.guesses.guesses).toBe(400);
  });
  it('the four places: the likeliest is the one it goes to first', () => {
    const { prior, order } = scales.bays;
    expect(prior!.indexOf(Math.max(...prior!))).toBe(order![0]);
    expect(Math.max(...prior!)).toBeCloseTo(scales.bays.scale[1], 6);
  });
});
