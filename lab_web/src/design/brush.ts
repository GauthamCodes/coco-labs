// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the one way every plan is drawn. Orange is where COCO goes, blue is what it knows, and COCO itself, walls and words have the colour of the text.
 */
export type RGB = readonly [number, number, number];
/** What each colour means on a plan (V10: dark everywhere). What COCO measures or computes has the site's one scale of colours besides (turbo.ts). */
export const DARK = { free: [18, 25, 33], near: [30, 41, 53], blocked: [58, 75, 93], wall: [124, 148, 170], checked: [47, 125, 255], now: [242, 194, 48], path: '#FF7A1A', ink: '#F1F5F8', quiet: '#9FB0BF', known: '#5AA5FF' } as const;
export type Colours = typeof DARK;
/** What everything fades to (design.css --bg). */
export const NIGHT = '#05080C';
/** A dark surface, and an edge on it; a page where one writes. */
export const LIVE = '#10161D', EDGE = '#74818A', FIELD = '#0B1016';
/** The squares a search checks now, or could check next: nearly white, because those it has checked have the scale of colours; and a path that lies on such squares. */
export const NEXT = '#E2EEFA', OVER = '#FFFFFF';
/** A forklift that waits: paler than one that drives (which is yellow, as they are). */
export const WAITS = '#F8E3A2';
/** An alarm, whoever moves besides COCO, and robots of a fleet, which are all COCOs. */
export const ALARM = '#C8201F', OTHER = '#8D9AA3', FLEET = [DARK.known, css(DARK.now), '#7BD389', '#F29BBF'] as const;
/** The same colour, seen through. */
export const faint = (colour: string, alpha: number) => `rgb(${[1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)).join(' ')} / ${alpha})`;
export function css([r, g, b]: RGB, alpha = 1): string { return alpha === 1 ? `rgb(${r}, ${g}, ${b})` : `rgb(${r} ${g} ${b} / ${alpha})`; }

/** COCO from above, in metres from its middle (x, y, length, width): its body and its wheels. */
export const COCO = [[-0.12, -0.105, 0.24, 0.21], ...[-1, 1].flatMap((x) => [-1, 1].map((y) => [0.09 * x - 0.0585, 0.1525 * y - 0.0225, 0.117, 0.045]))] as const;
/** Its arm, which points ahead. */
export const ARM = [[0.12, -0.02, 0.09, 0.04], [0.2, -0.05, 0.03, 0.1]] as const;

export type Stroke = readonly [width: number, colour: string];
/** A path: orange on the floor; white with a dark edge over squares that have colours of their own. */
export const PATH: readonly Stroke[] = [[6, css(DARK.free)], [3, DARK.path]], PATH_OVER: readonly Stroke[] = [[7, 'rgb(5 8 12 / .6)'], [3, OVER]];

/** Draws on a plan. A place (`P`) is a square or a point in metres; every size is in the page's own pixels, so that a phone's plan is as easy to read. */
export class Brush<P> {
  constructor(readonly g: CanvasRenderingContext2D, readonly px: number, readonly colours: Colours, readonly xy: (at: P) => [number, number]) {}
  /** One line through places, stroked once for each [width, colour]. */
  line(places: readonly P[], strokes: readonly Stroke[], dash: number[] = []) {
    const { g, px } = this;
    g.beginPath(); places.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...this.xy(p)));
    g.setLineDash(dash.map((d) => d * px)); g.lineJoin = 'round'; g.lineCap = dash.length ? 'butt' : 'round';
    for (const [width, colour] of strokes) { g.lineWidth = width * px; g.strokeStyle = colour; g.stroke(); }
    g.setLineDash([]);
  }
  /** COCO, `size` pixels long and facing `heading` (radians, 0 is east). It may be drawn larger than it is, to be seen. */
  coco(at: P, size = 17, { heading, colour = this.colours.ink as string, outline }: { heading?: number; colour?: string; outline?: boolean } = {}) {
    const { g, px } = this, [x, y] = this.xy(at), k = (size * px) / 0.35;
    g.save(); g.translate(x, y); if (heading) g.rotate(-heading);
    g.fillStyle = colour; g.strokeStyle = colour; g.lineWidth = 1.5 * px;
    for (const [x0, y0, l, w] of heading === undefined ? COCO : [...COCO, ...ARM]) g[outline ? 'strokeRect' : 'fillRect'](x0 * k, y0 * k, l * k, w * k);
    g.restore();
  }
  /** One square, much larger than it is. */
  square(at: P) {
    const { g, px } = this, [x, y] = this.xy(at), a = 9 * px;
    g.fillStyle = this.colours.ink; g.fillRect(x - a / 2, y - a / 2, a, a);
  }
  /** The goal. */
  ring(at: P, colour: string = this.colours.ink) {
    const { g, px } = this;
    g.beginPath(); g.arc(...this.xy(at), 5.5 * px, 0, 7);
    g.fillStyle = css(this.colours.free); g.fill(); g.lineWidth = 2.5 * px; g.strokeStyle = colour; g.stroke();
  }
  dot(at: P, radius: number, colour: string) {
    const { g, px } = this;
    g.beginPath(); g.arc(...this.xy(at), radius * px, 0, 7); g.fillStyle = colour; g.fill();
  }
  /** A word whose end, middle or start (`align`) is at a place, or some pixels beside it. */
  word(text: string, at: P, align: CanvasTextAlign = 'center', { colour = this.colours.ink as string, by: [right, down] = [0, 0] } = {}) {
    const { g, px } = this, [x, y] = this.xy(at);
    g.font = `500 ${14 * px}px Barlow, Arial, sans-serif`; g.textAlign = align; g.fillStyle = colour;
    g.fillText(text, x + right * px, y + (down + 5) * px);
  }
  /** The same thin frame on every plan: where the floor goes on, it closes the picture. */
  frame() {
    const { g, px } = this, { width: w, height: h } = g.canvas;
    g.lineWidth = px; g.strokeStyle = css(this.colours.wall); g.strokeRect(px / 2, px / 2, w - px, h - px);
  }
}

/** Give a canvas as many pixels as it has room for; null while it has no size. */
export function sized(c: HTMLCanvasElement): { px: number; w: number; h: number } | null {
  const px = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * px), h = Math.round(c.clientHeight * px);
  if (!w || !h) return null;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return { px, w, h };
}
