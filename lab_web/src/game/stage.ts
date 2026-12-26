// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: one drive: its picture, its world and its model in one place. Home makes the Depot's while somebody reads, and the page that drives takes it
 * over as it is: the canvas moves to that page, the camera flies in behind COCO, and nothing is loaded twice. Without that, the driving page
 * makes its own. World and model are made side by side; neither waits for the other.
 */
import type { EditorLevel } from '../editor/level_link';
import { FETCH_COLOUR_RULES } from './fetch_colour';
import { askFor, COCO, file, firstOf, json, SPECS, withoutChip } from './files';
import { giveUp, isKept, keep, take } from './kept';
import { PLACES, type Place } from './places';
import type { PlayPlanner } from './planners';
import { GameRenderer } from './render/GameRenderer';
import { FETCH_RUSH_RULES, LOAD_STAGES, type FetchRushMode } from './rules_view';
import { GameSession, type FetchColourId, type FirstStep, type GameKind, type GameTick, type SessionEvents, type WorldId } from './session';
import { ghostFor, ghostForColour, loadGhost, loadGhostIndex, type StackGhost } from './stack_ghost';
import { describe, type Spec, type WorldLook } from './world/describe';
import type { Tier } from './world/build3d';

export type Loaded = Spec & { start: { x: number; y: number; theta: number }; robot?: { radius?: number } };

export interface DriveOf {
  world: WorldId; game: GameKind; seed: number; tier: Tier; mode: FetchRushMode; planner: PlayPlanner; colour: FetchColourId; race: boolean; custom?: EditorLevel;
  /** where it begins, if there is a picture of that place (places.ts). `aisle`: COCO starts between two racks, and not where the World Spec puts it: driving freely in the Depot, and nothing else */
  place: Place | null;
}
const nameOf = (o: DriveOf) => JSON.stringify([o.world, o.game, o.seed, o.tier, o.mode, o.planner, o.colour, o.race, o.place, !!o.custom]);
/** A device that needs longer than this for a picture (ms) has no graphics chip to speak of: its strength belongs to the model. */
export const SLOW = 60;
/**
 * How long this device needs for a picture (ms), after its `first` one. That one is mostly preparation, above all in a browser that has just been started: 250 ms on a fast laptop,
 * and 26 from then on. So a device with a graphics chip is judged by the best of a few more; one without gets no more to do than it must.
 */
export async function pictureCost(r: Pick<GameRenderer, 'costs' | 'drawAll'>, first: number, chip: boolean, more = 3): Promise<number> {
  if (!chip && first >= 4 * SLOW) return first;
  r.drawAll();
  let cost = await r.costs();
  for (let k = 0; k < more && chip && cost > SLOW; k++) cost = Math.min(cost, await r.costs());
  return cost;
}
/** What the Depot is when nobody has asked for anything else. */
export const depotDrive = (tier: Tier, planner: PlayPlanner = 'astar'): DriveOf => ({ world: 'depot', game: 'free', seed: 1, tier, mode: 'phone', planner, colour: 'red', race: false, place: 'aisle' });

/** What COCO's model holds when the first picture was taken (tools/v10/places.py), so that its world can be drawn before the model is there. */
export interface First { tick: number; pose: [number, number, number]; lidar: { min: number; max: number; samples: number; range_max: number; mount: [number, number, number] }; ranges: (number | null)[]; actors: [string, number, number, number][] }

export interface StageEvents extends SessionEvents { onScene(): void; onFailed(words: string): void; onLoading(share: number): void }

export class Stage {
  readonly canvas = document.createElement('canvas');
  readonly renderer: GameRenderer;
  readonly name: string;
  session: GameSession | null = null;
  spec: Loaded | null = null;
  look: WorldLook | null = null;
  ghost: StackGhost | null = null;
  occupancy: Uint8Array | null = null;
  /** the last tick: whoever takes the stage over begins with it */
  latest: [GameTick, Float32Array] | null = null;
  first: First | null = null;
  /** the world is drawn; what went wrong, if something did; how much of the model is there (0 to 1) */
  sceneReady = false;
  /** how long this device needs for one picture (ms) */
  cost = 0;
  failed: string | null = null;
  share = 0;
  private gone = false;
  private ev: Partial<StageEvents> = {};
  /** the world is there, or it failed */
  readonly scene: Promise<void>;

  constructor(readonly of: DriveOf) {
    this.name = nameOf(of);
    this.renderer = new GameRenderer(this.canvas, of.tier, 'day');
    this.renderer.setSensors(true);
    this.scene = this.build().then(() => { if (this.gone) return; this.sceneReady = true; this.ev.onScene?.(); },
      (e) => { this.failed = `The world could not load: ${String(e)}`; this.ev.onFailed?.(this.failed); });
  }

  /** From here on `ev` hears what happens. What has happened already it reads from the fields above. */
  listen(ev: Partial<StageEvents>) { this.ev = ev; }

  private async build() {
    const { of, renderer: r } = this;
    const robot = r.loadRobot(file(COCO));
    const [spec, first] = await Promise.all([of.custom ? of.custom.spec as unknown as Loaded : json<Loaded>(`generated/arena/${SPECS[of.world]}`), of.place ? json<First>(firstOf(of.place)) : null]);
    this.spec = spec; this.first = first;
    this.look = describe(spec);
    await Promise.all([r.loadWorld(this.look, null, spec.robot?.radius ?? 0.22), robot]);
    if (this.gone) return;
    const [dx, dy] = spec.world_to_map as unknown as [number, number];
    r.pose = first?.pose ?? [spec.start.x + dx, spec.start.y + dy, spec.start.theta];
    if (first) { r.setActors(first.actors); r.showFirst(first); }
    if (of.race && (of.game === 'fetch_rush' || of.game === 'fetch_colour')) {
      const index = await loadGhostIndex(), entry = of.game === 'fetch_colour' ? ghostForColour(index, FETCH_COLOUR_RULES, of.colour) : ghostFor(index, FETCH_RUSH_RULES, of.mode, of.seed);
      if (entry) { this.ghost = await loadGhost(entry); r.prepareGhost(); }
    }
    if (of.world === 'proving' && !of.custom) r.prepareGhost();   // for the race, which can begin at any time
    await r.precompile();
    // the first picture, and the moment it is really there. A tab in the background answers its timers once a second, so what is measured there says nothing about the device
    let hidden = document.hidden;
    const hides = () => { hidden = true; };
    document.addEventListener('visibilitychange', hides);
    this.cost = await r.costs();
    if (!this.gone) {
      this.canvas.dataset.live = 'true';
      this.cost = await pictureCost(r, this.cost, !withoutChip(), hidden ? 0 : 3);
      r.cam.cuts = hidden ? withoutChip() : this.cost > SLOW;
    }
    document.removeEventListener('visibilitychange', hides);
  }

  /** Start the model, if it has not started: as soon as the world's own files are there, whatever becomes of them. */
  async start(): Promise<GameSession | null> {
    await askFor(this.of.world, this.of.place);   // (asked for already; what is new is only that they are here, and the line is free)
    return this.gone ? null : this.begin();
  }
  private begin(): GameSession {
    if (this.session) return this.session;
    const { of } = this, at = of.place === 'aisle' ? FIRST : null;
    const s = this.session = new GameSession(of.world, of.game, of.seed, {
      onWorld: (w, o) => {
        this.occupancy = o; this.tell(1);
        if (w.game.ros) this.renderer.setRos(w.game.ros, { width: w.width, height: w.height, resolution: w.resolution, origin: w.origin }, o);
        this.ev.onWorld?.(w, o);
      },
      onTick: (t, ranges) => { this.latest = [t, ranges]; if (this.ev.onTick) this.ev.onTick(t, ranges); else this.draw(t, ranges); },
      onError: (stage, m) => { this.failed = `${stage}: ${m}`; this.ev.onError?.(stage, m); },
      onFamily: (m) => this.ev.onFamily?.(m),
    }, of.mode, of.race ? 'astar' : of.planner, of.colour, of.custom ? JSON.stringify(of.custom.spec) : undefined, at);
    s.client.worker.addEventListener('message', (m: MessageEvent<{ type: string; name?: string; share?: number }>) => {
      const d = m.data, k = d.type === 'mark' ? LOAD_STAGES.findIndex((x) => (x.marks as readonly string[]).includes(d.name!)) : -1;
      if (d.type === 'loading') this.tell(0.75 * d.share!);
      else if (k > 0) this.tell(0.75 + (0.25 * k) / LOAD_STAGES.length);
    });
    return s;
  }
  private tell(share: number) { if (share <= this.share) return; this.share = share; this.ev.onLoading?.(share); }

  /** What a tick changes in the picture, for a page that only looks: people, forklifts and what COCO's laser measures. */
  draw(t: GameTick, ranges: Float32Array) {
    const w = this.session?.world, r = this.renderer;
    if (!w) return;
    r.pose = t.pose;
    if (t.game?.objects && w.game.objects) r.setObjects(new Map(w.game.objects.map((o) => [o.id, o])), t.game.objects);
    if (t.game?.actors) r.setActors(t.game.actors);
    r.setScan(ranges, { min: w.lidar.angle_min, max: w.lidar.angle_max, samples: w.lidar.samples }, w.lidar.mount as [number, number, number], w.lidar.range_max, { tf: null, tickPose: t.pose, v: t.v, w: t.w, goal: null });
  }

  /** Home made it, and nobody has taken it over yet. */
  get waiting() { return isKept(this); }
  wait() { keep(this); }
  /** Somebody drives it: whoever comes next needs one of their own. */
  driven = false;
  private owner = 0;
  /**
   * It belongs to the page that calls this, from now until the function it gets back is called: then the next page may take it over, in the same
   * moment or never. When another page has taken it meanwhile, that function does nothing.
   */
  claim(): () => void {
    const me = ++this.owner;
    return () => { if (this.owner !== me) return; this.ev = {}; if (this.driven) this.dispose(); else { keep(this); giveUp(this); } };
  }
  dispose() {
    if (this.gone) return;
    this.gone = true;
    this.session?.close();
    this.renderer.dispose();
    this.canvas.remove();
  }
}

/** Where the free drive of the Depot begins, and how long its world has been going then: the moment of its picture (tools/v10/places.py). */
export const FIRST: FirstStep = { x: PLACES.aisle[0], y: PLACES.aisle[1], theta: PLACES.aisle[2], ticks: 19 };
/** The drive that is ready, if it is this one; else a new one. */
export const stageFor = (of: DriveOf): Stage => take(nameOf(of)) ?? new Stage(of);
