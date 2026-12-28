// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Drive's one action button. It offers what COCO can do right now, from the model's own state (rules_view's
 * primaryAction reads Grasp Assist's phases and refusals): put down what it carries, pick up what it can reach, drive
 * to the place set on the map, or set one. In a round with an order it offers to drive to what the order asks for.
 */
import { cargoOrder, hasCargoOrder, primaryAction } from '../game/rules_view';
import type { Candidate, GameKind, GameTick, GameZone } from '../game/session';

export interface Action {
  kind: 'set' | 'go' | 'auto' | 'grab' | 'drop' | 'busy' | 'point';
  label: string;
  /** pressing it does something now */
  can: boolean;
  /** a few words under the label: why not, or where to take what COCO carries */
  why?: string;
  target?: string;
  /** 0..1 while the arm works */
  progress?: number;
}

export function driveAction(o: { game?: GameKind; /** COCO is lost, and the driver has to say where it is */ lost?: boolean; tick: GameTick | null; cands: Candidate[]; zones: GameZone[]; goal: [number, number] | null;
  /** the goal COCO was last sent to: a new one needs its own Go */
  sent: [number, number] | null; auto: boolean; latched: boolean }): Action {
  const game = o.game ?? 'free', order = hasCargoOrder(game);
  if (o.latched) return { kind: 'set', label: o.lost ? 'Point to it' : 'Set goal', can: false, why: 'Stopped' };
  if (o.lost) return { kind: 'point', label: 'Point to it', can: true };
  const p = primaryAction({ game, tick: o.tick, cands: o.cands, zones: o.zones, goal: null, auto: o.auto, latched: false });
  if (p.kind === 'busy') return { kind: 'busy', label: p.label === 'DROPPING' ? 'Letting go' : 'Grabbing', can: false, progress: p.progress };
  if (p.enabled) return { kind: p.kind as 'grab' | 'drop', label: p.kind === 'drop' ? 'Drop' : 'Grab', can: true, target: p.target };
  if (o.goal && !(o.auto && o.sent === o.goal)) return { kind: 'go', label: 'Go', can: true };
  if (order && !o.auto) return { kind: 'auto', label: 'Go there', can: true, why: 'COCO drives' };
  // (driving freely, what COCO cannot take is no reason to lose the button for the goal: PlayGame says why it can't)
  if (p.kind === 'grab' && order) return { kind: 'grab', label: 'Grab', can: false, why: p.why, target: p.target };
  if (p.kind === 'drop') {
    // with an order, the dock it asks for; driving freely any drop zone takes it, so the nearest (v8.0.1 fourth look P3)
    const to = cargoOrder(o.tick)?.[1], [x, y] = o.tick?.pose ?? [0, 0], far = (z: GameZone) => Math.hypot(z.center[0] - x, z.center[1] - y);
    const bay = o.zones.filter((z) => z.role === 'drop' && (!order || z.id === to)).sort((a, b) => far(a) - far(b))[0];
    return { kind: 'set', label: 'Set goal', can: true, why: bay ? `Take it to ${bay.label ?? bay.id}` : undefined };
  }
  return { kind: 'set', label: 'Set goal', can: true };
}
