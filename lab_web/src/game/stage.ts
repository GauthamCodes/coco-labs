// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: one drive: its picture, its world and its model in one place. Home makes the Depot's while somebody reads, and the page that drives takes it
 * over as it is: the canvas moves to that page, the camera flies in behind COCO, and nothing is loaded twice. Without that, the driving page
 * makes its own. World and model are made side by side; neither waits for the other.
 */
import type { EditorLevel } from '../editor/level_link';
import { FETCH_COLOUR_RULES } from './fetch_colour';
import { askFor, COCO, file, FIRST_SCENE, json, SPECS } from './files';
import { giveUp, isKept, keep, take } from './kept';
import type { PlayPlanner } from './planners';
import { GameRenderer } from './render/GameRenderer';
import type { Scene } from './render/camera';
import { FETCH_RUSH_RULES, LOAD_STAGES, type FetchRushMode } from './rules_view';
import { GameSession, type FetchColourId, type FirstStep, type GameKind, type GameTick, type SessionEvents, type WorldId } from './session';
import { ghostFor, ghostForColour, loadGhost, loadGhostIndex, type StackGhost } from './stack_ghost';
import { describe, type Spec, type WorldLook } from './world/describe';
import type { Tier } from './world/build3d';

export type Loaded = Spec & { start: { x: number; y: number; theta: number }; robot?: { radius?: number } };

export interface DriveOf {
  world: WorldId; game: GameKind; seed: number; tier: Tier; mode: FetchRushMode; planner: PlayPlanner; colour: FetchColourId; race: boolean; custom?: EditorLevel;
  /** COCO starts between two racks, where the pictures of Home and of the drive were taken, and not where the World Spec puts it: driving freely in the Depot, and nothing else */
  aisle: boolean;
}
const nameOf = (o: DriveOf) => JSON.stringify([o.world, o.game, o.seed, o.tier, o.mode, o.planner, o.colour, o.race, o.aisle, !!o.custom]);
/** A device that needs longer than this for a picture (ms) has no graphics chip to speak of: its strength belongs to the model. */
export const SLOW = 60;
/** What the Depot is when nobody has asked for anything else. */
export const depotDrive = (tier: Tier, planner: PlayPlanner = 'astar'): DriveOf => ({ world: 'depot', game: 'free', seed: 1, tier, mode: 'phone', planner, colour: 'red', race: false, aisle: true });

/** What COCO's model holds when the first picture was taken (tools/v10/first_scene.py), so that its world can be drawn before the model is there. */
export interface First { tick: number; pose: [number, number, number]; lidar: { min: number; max: number; samples: number; range_max: number; mount: [number, number, number] }; ranges: (number | null)[]; actors: [string, number, number, number][] }

/**
 * The cameras of the two pictures (public/scene/), each on a wide and on an upright screen: where they stand, what they look at, their lens (degrees,
 * up and down) and the shape they were taken in. The page shows a picture as large as the screen and cuts off what is over; the lens follows that.
 */
interface Shot extends Scene { shape: number }
/** COCO's arm as Home shows it: raised, the gripper forward */
const UP = [-1, -0.95] as const;
export const SHOTS: Record<'home' | 'drive', { wide: Shot; tall: Shot }> = {
  home: { wide: { from: [26.781, 17.645, 0.35], to: [27.698, 17.246, 0.222], fov: 50, shape: 1.6, arm: UP }, tall: { from: [26.691, 17.538, 0.5], to: [27.5, 16.95, 0.29], fov: 66, shape: 0.75, arm: UP } },
  drive: { wide: { from: [26.35, 16.95, 0.8], to: [29.9, 16.95, 0.05], fov: 55, shape: 1.6 }, tall: { from: [26.15, 16.95, 0.95], to: [29.7, 16.95, 0.08], fov: 72, shape: 0.75 } },
};
/** From the same place, COCO nearer the middle: where a phone that has just been turned begins its flight. No words need room beside it there, and STOP is on the right. */
export const TURNED = (aspect: number): Scene => ({ ...shot('home')(aspect), to: [27.579, 17.043, 0.2] });
export const shot = (of: 'home' | 'drive') => (aspect: number): Scene => {
  const s = aspect <= 1 ? SHOTS[of].tall : SHOTS[of].wide;
  return { ...s, fov: (2 * Math.atan(Math.tan((s.fov * Math.PI) / 360) * Math.min(1, s.shape / aspect)) * 180) / Math.PI };
};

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
    const [spec, first] = await Promise.all([of.custom ? of.custom.spec as unknown as Loaded : json<Loaded>(`generated/arena/${SPECS[of.world]}`), of.aisle ? json<First>(FIRST_SCENE) : null]);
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
    // the first picture, and the moment it is really there
    this.cost = await r.costs();
    if (this.gone) return;
    this.canvas.dataset.live = 'true';
    if (this.cost < 4 * SLOW) { r.drawAll(); this.cost = await r.costs(); }   // (what the first one took was mostly preparation)
    r.cam.cuts = this.cost > SLOW;
  }

  /** Start the model, if it has not started: as soon as the world's own files are there, whatever becomes of them. */
  async start(): Promise<GameSession | null> {
    await askFor(this.of.world, this.of.aisle);   // (asked for already; what is new is only that they are here, and the line is free)
    return this.gone ? null : this.begin();
  }
  private begin(): GameSession {
    if (this.session) return this.session;
    const { of } = this, at = this.of.aisle ? FIRST : null;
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

/** Where the free drive of the Depot begins, and how long its world has been going then: the moment of the pictures (public/scene/first.json). */
export const FIRST: FirstStep = { x: 27.5, y: 16.95, theta: 0, ticks: 19 };
/** The drive that is ready, if it is this one; else a new one. */
export const stageFor = (of: DriveOf): Stage => take(nameOf(of)) ?? new Stage(of);
