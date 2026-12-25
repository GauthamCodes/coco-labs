// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V10: what the colours of a picture mean, in numbers. One scale of colours for all that COCO measures and computes (turbo.ts); this says what it stands for here. */
import { FAR, NEAR, SCALE_CSS, TICKS } from './turbo';

export function Scale({ title, says, ticks, testId, over = false }: { title: string; /** the same in words, for who cannot see it */ says: string; /** what stands below it, and where (0 to 1) */ ticks: readonly { name: string; at: number }[]; testId?: string; /** it lies on what it explains, and brings its own ground */ over?: boolean }) {
  return <div className="cl-scale" data-testid={testId} data-over={over || undefined} role="img" aria-label={says}>
    <p>{title}</p><i style={{ background: SCALE_CSS }} /><ul>{ticks.map(({ name, at }) => <li key={name} style={{ left: `${100 * at}%` }}>{name}</li>)}</ul></div>;
}

/** The same in one line, under a small picture: the two ends, the colours between them, and what they stand for. */
export const Key = ({ says, from, to }: { says: string; from: string; to: string }) => <p className="cl-key">{says}: <span>{from}<i style={{ background: SCALE_CSS }} role="img" aria-label="blue to red" />{to}</span></p>;

const LASER = TICKS.map(({ m, at }) => ({ name: `${m} m`, at }));
/** COCO's laser. Equal steps on it are equal ratios. */
export const LaserScale = () => <Scale title="What its laser measures" says={`The colours of the laser: red is ${NEAR} metre and less, green 2 to 3 metres, blue ${FAR} metres and more.`} ticks={LASER} testId="laser-scale" />;
