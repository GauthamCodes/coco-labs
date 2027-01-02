// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * What Drive says about the forklifts and the people, and the path it records, from the model's own state
 * (coco_lab.games.ActorAvoid and Actors). 2026-12-28, the v8.0.1 fourth look, each checked against the model:
 *
 * - waiting -> go: ActorAvoid waits for a MOVING actor and, after its longest wait, goes on "(the actors stop for COCO)".
 *   Drive said "The forklift has stopped, so COCO goes on", which is not what happened.
 * - "stopped for COCO": an actor's hold flickers on and off tick by tick, and the line was said each time it came back.
 * - a touch: the covering discs that COCO bumps into reach 0.25 m past a forklift's box at its ends (games.py, beside
 *   ACTOR_STOP_MARGIN), and the clearance is measured to the box: at 0.25 a forklift's bump read "COCO touched something".
 * - /plan: a re-plan round an actor sets COCO's path without a new plan in the tick's list, so /plan went on with the old one;
 *   and a search that found nothing was recorded as an empty Path.
 */
import type { AvoidState } from '../game/session';

const who = (actor: string | null | undefined) => (actor?.startsWith('walker') ? 'person' : 'forklift');

/** The line to say when AUTO's reaction to an actor changes, or null. */
export function avoidWords(av: AvoidState | undefined, before: AvoidState | undefined): string | null {
  if (!av || av.state === before?.state) return null;
  if (av.state === 'replanned') return `COCO found another way round the ${who(av.actor)}.`;
  if (av.state === 'go' && before?.state === 'waiting') return `COCO goes on: the ${who(before.actor || av.actor)} will stop for it.`;
  return null;
}

/** Say again for the same actor only after this long (ms). */
export const HELD_AGAIN_MS = 8000;

/** "Stopped for COCO", when an actor first holds: not again while the same one flickers, again for another one or much later. */
export class HeldNotice {
  private last: { id: string; at: number } | null = null;
  private was: string | undefined;
  next(held: readonly string[] | undefined, now: number): string | null {
    const id = held?.[0];
    const fresh = !!id && id !== this.was;
    this.was = id;
    if (!fresh || !id) { if (id && this.last?.id === id) this.last.at = now; return null; }
    if (this.last && this.last.id === id && now - this.last.at < HELD_AGAIN_MS) { this.last.at = now; return null; }
    this.last = { id, at: now };
    return id.startsWith('walker') ? 'Somebody stopped for COCO.' : 'A forklift stopped for COCO.';
  }
}

/** Within this clearance (m) to an actor's box, a bump is that actor: its covering discs reach 0.25 m past the box. */
export const CONTACT_ACTOR_M = 0.3;

export function touchWords(clearance: number | undefined, nearest: string | null | undefined): string {
  if (clearance === undefined || !(clearance < CONTACT_ACTOR_M) || !nearest) return 'COCO touched something.';
  return `COCO and a ${who(nearest)} touched.`;
}

/** What /plan carries this tick: a re-plan round an actor, else a plan that was found, else nothing. */
export function framePlan(last: { status: string; waypoints: readonly (readonly number[])[] } | null | undefined, av: AvoidState | undefined): [number, number][] | null {
  if (av?.waypoints?.length) return av.waypoints.map((w) => [w[0], w[1]] as [number, number]);
  if (last && last.status === 'found' && last.waypoints.length) return last.waypoints.map((w) => [w[0], w[1]] as [number, number]);
  return null;
}

/**
 * What is said when Grasp Assist goes on to its next step (coco_lab.grasp_assist): a grab, a grab that did not work, or a put-down that STOP or a drive key
 * broke off. Then COCO goes on holding, and that is no new grab (v8.0.1); after STOP nothing is said, because how to drive again stands there. Null: nothing new.
 */
export function assistWords(now: { phase: string; reason: string } | null | undefined, before: { phase: string } | null | undefined, stopped: boolean): { says: string; grabbed?: true; refused?: true } | null {
  if (!now || !before || now.phase === before.phase) return null;
  if (now.phase === 'carry') return before.phase !== 'release' ? { says: 'COCO has it.', grabbed: true } : stopped ? null : { says: 'COCO still holds it.' };
  if (now.phase === 'idle' && before.phase !== 'release' && now.reason) return { says: now.reason.length > 46 ? `${now.reason.slice(0, 44)}…` : now.reason, refused: true };
  return null;
}
