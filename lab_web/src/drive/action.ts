// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Drive's one action button. It offers what COCO can do right now, from the model's own state (rules_view's
 * primaryAction reads Grasp Assist's phases and refusals): put down what it carries, pick up what it can reach, drive
 * to the place set on the map, or set one.
 */
import { primaryAction } from '../game/rules_view';
import type { Candidate, GameTick, GameZone } from '../game/session';

export interface Action {
  kind: 'set' | 'go' | 'grab' | 'drop' | 'busy';
  label: string;
  /** pressing it does something now */
  can: boolean;
  /** a few words under the label: why not, or where to take what COCO carries */
  why?: string;
  target?: string;
  /** 0..1 while the arm works */
  progress?: number;
}

export function driveAction(o: { tick: GameTick | null; cands: Candidate[]; zones: GameZone[]; goal: [number, number] | null;
  /** the goal COCO was last sent to: a new one needs its own Go */
  sent: [number, number] | null; auto: boolean; latched: boolean }): Action {
  if (o.latched) return { kind: 'set', label: 'Set goal', can: false, why: 'Stopped' };
  const p = primaryAction({ game: 'free', tick: o.tick, cands: o.cands, zones: o.zones, goal: null, auto: o.auto, latched: false });
  if (p.kind === 'busy') return { kind: 'busy', label: p.label === 'DROPPING' ? 'Letting go' : 'Grabbing', can: false, progress: p.progress };
  if (p.enabled) return { kind: p.kind as 'grab' | 'drop', label: p.kind === 'drop' ? 'Drop' : 'Grab', can: true, target: p.target };
  if (o.goal && !(o.auto && o.sent === o.goal)) return { kind: 'go', label: 'Go', can: true };
  if (p.kind === 'grab') return { kind: 'grab', label: 'Grab', can: false, why: p.why, target: p.target };
  if (p.kind === 'drop') {
    const bay = o.zones.find((z) => z.role === 'drop');
    return { kind: 'set', label: 'Set goal', can: true, why: bay ? `Take it to ${bay.label ?? bay.id}` : undefined };
  }
  return { kind: 'set', label: 'Set goal', can: true };
}
