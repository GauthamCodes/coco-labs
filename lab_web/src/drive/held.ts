// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The drive keys that are down: WASD and the arrows.
 *
 * 2026-12-28: when a page, the map or the data opens, whatever is held is let go (V9), and a key that is still down stays let
 * go until it is lifted. Before, the key's own repeats (a held key sends one every 30 ms or so) put it back at once, and COCO
 * drove on under the map.
 */

const KEY: Record<string, 'f' | 'b' | 'l' | 'r'> = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
const LETTER = { f: 'W', l: 'A', b: 'S', r: 'D' } as const;

export const isDriveKey = (code: string) => code in KEY;

export class HeldKeys {
  private down = new Map<string, 'f' | 'b' | 'l' | 'r'>();
  /** down when everything was let go, and not lifted since */
  private dropped = new Set<string>();

  /** A key went down (or repeats). True if it now drives. */
  press(code: string, repeat: boolean): boolean {
    const k = KEY[code];
    if (!k) return false;
    if (repeat && this.dropped.has(code)) return false;
    this.dropped.delete(code);
    this.down.set(code, k);
    return true;
  }
  release(code: string) { this.down.delete(code); this.dropped.delete(code); }
  /** a page, the map or the data opened: let go, and keep a key that is still down let go until it is lifted */
  drop() { for (const c of this.down.keys()) this.dropped.add(c); this.down.clear(); }
  /** the window lost the focus: its releases will never come, so nothing is remembered */
  clear() { this.down.clear(); this.dropped.clear(); }
  get size() { return this.down.size; }
  has(k: 'f' | 'b' | 'l' | 'r') { for (const v of this.down.values()) if (v === k) return true; return false; }
  dirs() {
    const f = (this.has('f') ? 1 : 0) - (this.has('b') ? 1 : 0), t = (this.has('l') ? 1 : 0) - (this.has('r') ? 1 : 0);
    return { forward: f + 0, turn: t + 0 };
  }
  /** what is held, as the letters drawn on the stick */
  letters(): string[] { return (['f', 'l', 'b', 'r'] as const).filter((k) => this.has(k)).map((k) => LETTER[k]); }
  /** the same keys always give the same text, whatever order they went down in */
  key() { return [...new Set(this.down.values())].sort().join(''); }
}
