// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the same goal from the same place, driven by the model and by COCO's ROS 2 software (R5.3). */
import type { Side } from '../live/model_vs_live';

export interface Comparison { goal: [number, number]; model: Side | null; modelNote: string; live: Side }

/** How a run ended, as a person says it. An ending not listed here is quoted as it was reported. */
const ENDS: Record<string, string> = { succeeded: 'and got there', stopped: 'and was stopped', 'taken over': 'until someone took over', aborted: 'and Nav2 gave up', canceled: 'and the goal was cancelled', cancelled: 'and the goal was cancelled' };
export const words = (s: Side | null, waiting: string) => !s ? waiting
  : s.time_s === null ? 'is driving'
    : `${s.length_m === null ? 'drove for' : `drove ${s.length_m.toFixed(2)} m in`} ${s.time_s.toFixed(1)} s ${ENDS[s.status] ?? `and ended with “${s.status}”`}`;

export function CompareNote({ c, onClose }: { c: Comparison; onClose(): void }) {
  return <section className="dr-note dr-compare" data-wide data-testid="r5-compare" aria-label="The same goal, driven by the model and by ROS 2">
    <p data-testid="r5-compare-model"><i className="dr-key" data-line="model" aria-hidden="true" /><b>The model</b> {words(c.model, c.modelNote)}</p>
    <p data-testid="r5-compare-live"><i className="dr-key" data-line="live" aria-hidden="true" /><b>ROS 2 in Gazebo</b> {words(c.live, 'is driving')}</p>
    <nav><span>Same start and goal, in simulated seconds</span><button type="button" aria-label="Close the comparison" onClick={onClose}>Close</button></nav>
  </section>;
}
