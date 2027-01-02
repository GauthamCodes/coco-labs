// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import type { Level } from './model';

/** V9: what the world editor calls a piece, and what is wrong with a floor, in words. */

const and = (n: string[]) => (n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`);

/** "Rack 2": the second rack that was put down. */
export function pieceName(l: Level, id: string): string {
  const p = l.pieces.find((q) => q.id === id);
  if (!p) return id.startsWith('outer_') ? 'The outer wall' : id;
  return `${p.kind[0].toUpperCase()}${p.kind.slice(1)} ${l.pieces.filter((q) => q.kind === p.kind).indexOf(p) + 1}`;
}

/** The piece a refusal is about, to mark it on the plan. */
export const wrongPiece = (errors: string[]) => errors.map((e) => /^kit '(\w+)':/.exec(e)?.[1]).find(Boolean) ?? null;

/** The reader's refusals (coco_lab.worldspec and coco_lab.level_check) as one sentence or two; what it says itself if it is none of these. */
export function wrongInWords(l: Level, errors: string[]): string {
  const other = errors.find((e) => !/^goal \d+ /.test(e));
  if (!other) {
    // the goals the reader names, by what is wrong with each: off the floor, in or beside something, no way there
    const kind = (e: string) => (/ is outside the map$/.test(e) ? 'off' : / lies inside or too close to something/.test(e) ? 'into' : 'far');
    const goals = (k: string) => errors.filter((e) => kind(e) === k).map((e) => /^goal (\d+) /.exec(e)![1]);
    const off = goals('off'), into = goals('into'), far = goals('far');
    const them = (k: string[]) => `Goal${k.length > 1 ? 's' : ''} ${and(k)}`, are = (k: string[]) => (k.length > 1 ? 'are' : 'is');
    return [
      off.length ? `${them(off)} ${are(off)} not on the floor.` : '',
      into.length ? `${them(into)} ${are(into)} in something, or too close to it. Move ${into.length > 1 ? 'them' : 'it'}.` : '',
      far.length ? `COCO can’t get to goal${far.length > 1 ? 's' : ''} ${and(far)}. No way there is wide enough.` : '',
    ].filter(Boolean).join(' ');
  }
  if (/fit at the start/.test(other)) return 'COCO doesn’t fit where it starts.';
  const [, id, what] = /^kit '(\w+)': (.*)$/.exec(other) ?? [];
  if (!id) return other;
  const name = pieceName(l, id), free = `${name} needs 1.2 m of free floor on its open side`, there = /^'(\w+)' stands in its \S+ aisle/.exec(what);
  if (there) return `${free}. ${pieceName(l, there[1])} stands there.`;
  if (/aisle runs outside/.test(what)) return `${free}, and the floor ends there.`;
  if (/^outside the bounds/.test(what)) return `${name} is not on the floor.`;
  if (/runs past the end of/.test(what)) return `${name} is too close to the end of its wall.`;
  return `${name}: ${what}`;
}
