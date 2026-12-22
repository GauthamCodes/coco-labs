// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the same goal from the same place, driven by the model and by COCO's ROS 2 software (R5.3). */
import type { Side } from '../live/model_vs_live';

export interface Comparison { goal: [number, number]; model: Side | null; modelNote: string; live: Side }

const words = (s: Side | null, waiting: string) => !s ? waiting
  : s.time_s === null ? 'driving'
    : `${(s.length_m ?? 0).toFixed(2)} m driven in ${s.time_s.toFixed(1)} s, ${s.status}`;

export function CompareNote({ c, onClose }: { c: Comparison; onClose(): void }) {
  return <section className="dr-note" data-wide data-testid="r5-compare" aria-label="The same goal, driven by the model and by ROS 2">
    <p data-testid="r5-compare-model"><i className="dr-key" data-line="model" aria-hidden="true" /><b>The model</b> {words(c.model, c.modelNote)}</p>
    <p data-testid="r5-compare-live"><i className="dr-key" data-line="live" aria-hidden="true" /><b>ROS 2 in Gazebo</b> {words(c.live, 'driving')}</p>
    <nav><span>Same start and goal, in simulated seconds</span><button type="button" aria-label="Close the comparison" onClick={onClose}>Close</button></nav>
  </section>;
}
