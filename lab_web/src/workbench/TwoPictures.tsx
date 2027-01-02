// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what two methods did on the same route, side by side: COCO's floor from above, with the searches, the paths and the
 * drives as they were (tools/v9/draw_answers.py draws them from the runs themselves). The route is the one that the
 * question's chart marks first.
 */
import { NUMBERS, WORDS, type Tally } from './answers';
import raw from './answer_pictures.json';
import { Key } from '../design/Scale';

const BASE = import.meta.env.BASE_URL;
export const PICTURED = raw as Record<string, { scenario: number; chains: string[]; ended: string[]; /** what the costliest square cost that either search checked, in steps: the red end of the colours */ most?: number }>;
const pictureOf = (id: string, side: 'a' | 'b') => `${BASE}research/${id}-${side}.webp`;

export function TwoPictures({ id, href, link, brief = false }: { id: string; href: string; link: string; brief?: boolean }) {
  const w = WORDS[id], d = NUMBERS[id], names = w.names ?? d.names, pair = d.pairs.find((p) => p[0] === PICTURED[id].scenario)!;
  const says = (i: 0 | 1) => w.here((i ? pair[2] : pair[1])!);
  const most = PICTURED[id].most;
  return <figure className="rs-two" data-testid="two-pictures">
    <a href={href} className="rs-two-maps">{(['a', 'b'] as const).map((s, i) => <img key={s} src={pictureOf(id, s)} width="936" height="624" alt={`${names[i]} on the floor, seen from above. ${says(i as 0 | 1)}`} />)}</a>
    {([0, 1] as const).map((i) => <p key={i}><b>{names[i]}</b>{w.is[i][0] === ':' ? '' : ' '}{w.is[i]} {says(i)}</p>)}
    {most !== undefined && <Key says="What it cost to get to a square, in steps" from="0" to={most.toLocaleString('en-US')} />}
    <figcaption>{brief ? '' : `${w.see} ${w.ends ?? 'The dot is where COCO starts, the ring where it has to go.'}`.trimEnd() + ' '}<a href={href} data-testid="rs-see">{link}</a></figcaption>
  </figure>;
}

/** One block for every route (or drive, or round): orange where the method that the answer names did better, blue where the other one did, dark where
 * it made no difference. Where only finished drives can be compared by their numbers, one that only one method finished counts for that one (tally). */
export function TallyBar({ t }: { t: Tally }) {
  const n = t.first + t.second + t.none, W = 320, H = 20, w = W / n, gap = n > 60 ? 0 : 2;
  const part = (from: number, count: number, name: string) => (gap ? Array.from({ length: count }, (_, i) => <rect key={`${name}${i}`} className={name} x={(from + i) * w} width={w - gap} height={H} />)
    : count > 0 && <rect key={name} className={name} x={from * w} width={count * w} height={H} />);
  return <svg className="rs-tally" viewBox={`0 0 ${W} ${H}`} width={W} height={H} preserveAspectRatio="none" aria-hidden="true">{part(0, t.first, 'ty-first')}{part(t.first, t.second, 'ty-second')}{part(t.first + t.second, t.none, 'ty-none')}</svg>;
}
