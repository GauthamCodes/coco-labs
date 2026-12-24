// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the recordings that chapters play back, as tools/v9/make_chapters.py packs them. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { boundedGunzip } from '../bundle/gzip';

export interface Packed { rows: number; columns: number; unit: number; data: string }

/** Rows of numbers, one after another; NaN where nothing was measured. */
export async function numbers({ rows, columns, unit, data }: Packed): Promise<Float32Array> {
  const n = rows * columns, bytes = await boundedGunzip(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), 2 * n), out = new Float32Array(n);
  if (bytes.length !== 2 * n) throw new Error('a recording of an unexpected size');
  for (let c = 0; c < columns; c++) for (let r = 0, v = 0; r < rows; r++) {
    const i = c * rows + r;
    v = (v + (bytes[i] | (bytes[n + i] << 8))) & 0xffff;
    out[r * columns + c] = v === 32767 ? NaN : ((v << 16) >> 16) * unit;
  }
  return out;
}

const kept = new Map<string, Promise<unknown>>();
/** A file of the site. It is fetched once; `read` makes of it what this asker needs (two pages want different parts of course.json, so what `read` made is not kept). */
export function file<T>(url: string, read: (json: never) => T | Promise<T>): Promise<T> {
  let got = kept.get(url);
  if (!got) {
    got = fetch(url, { credentials: 'omit' }).then((r) => { if (!r.ok) throw new Error('The recording did not load.'); return r.json(); });
    got.catch(() => kept.delete(url));
    kept.set(url, got);
  }
  return got.then((json) => read(json as never));
}

/** Something the page loads when `now`: undefined while it is on its way, null when it did not come. The second value asks again. */
export function useLoaded<T>(load: () => Promise<T>, now = true): [T | null | undefined, () => void] {
  const [got, setGot] = useState<T | null>(), here = useRef(true), how = useRef(load);
  const ask = useCallback(() => { setGot(undefined); how.current().then((v) => { if (here.current) setGot(v); }, () => { if (here.current) setGot(null); }); }, []);
  useEffect(() => { here.current = true; if (now) ask(); return () => { here.current = false; }; }, [ask, now]);
  return [got, ask];
}

/** The way each digit goes, [rows, columns]: clockwise from north. */
const STEPS = [[-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1]];
/** A path as the builders write it, its first square and then one digit a step, as squares [row, column]. */
export function walk(first: number, steps: string, width: number): [number, number][] {
  let r = Math.floor(first / width), c = first % width;
  return [[r, c], ...[...steps].map((d): [number, number] => [r += STEPS[+d][0], c += STEPS[+d][1]])];
}
/** A map's squares, one byte each. */
export const bytes = (text: string, n: number) => boundedGunzip(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)), n);
