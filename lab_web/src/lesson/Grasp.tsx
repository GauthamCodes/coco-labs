// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: chapter 11, "Picking things up": COCO's own arm, four things to pick up, and a window 5.5 millimetres wide. COCO's
 * model says whether it can and how the arm moves; the 3D stage of Home shows it.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { CocoStage, POSES } from '../design/coco_stage';
import { css } from '../design/brush';
import { useSeen } from '../home/useSeen';
import { reducedMotion } from '../prefs';
import { Band, Chapter, End, finish, Part, Parts, Shown, Told, useChapter } from './Chapter';
import { Dial, Pick } from './Dial';
import { useModel, type Scenes } from './model';
import { Scene, type View } from './Scene';
import { setupOf } from './setup';

const BASE = import.meta.env.BASE_URL;
type Item = Scenes['pick']['in']['item'];
const ITEMS: { id: Item; name: string; colour: number }[] = [{ id: 'canister', name: 'Steel can', colour: 0x2f62b8 }, { id: 'plastic_bottle', name: 'Plastic bottle', colour: 0xf2f4f5 }, { id: 'paint_tin', name: 'Paint tin', colour: 0xb9c0c5 }, { id: 'low_tin', name: 'Low tin', colour: 0x8a5a3a }];
/** The window (coco_config/robot.py, approach_window), in millimetres from COCO's middle. */
export const WINDOW = { near: 151, far: 156.5 } as const;
const wide = (WINDOW.far - WINDOW.near).toFixed(1);
/** The forearm's direction for two joint angles: coco_lab/arm.py's fk. */
const PHI1 = 0.007576, GAMMA0 = -0.021274, S = [-0.075, 0.1485], L1 = 0.15, L2 = 0.086739;
export function pinch(shoulder: number, elbow: number): { x: number; z: number; angle: number } {
  const a = PHI1 - shoulder, angle = a + GAMMA0 + elbow;
  return { x: S[0] + L1 * Math.cos(a) + L2 * Math.cos(angle), z: S[1] + L1 * Math.sin(a) + L2 * Math.sin(angle), angle };
}

type Answer = Scenes['pick']['out'];
/** The first second of the model's script unfolds the arm. Here it is unfolded already, with its fingers open. */
const REST = 10;
/** COCO, the thing in front of it, and the window on the floor. */
class Table {
  readonly stage: CocoStage;
  private readonly thing = new THREE.Group();
  private readonly body = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }));
  private readonly stand = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1, 0.075), new THREE.MeshStandardMaterial({ color: 0x9aa5ac, roughness: 0.8 }));
  private answer: Answer | null = null;
  private height = 0;
  constructor(canvas: HTMLCanvasElement) {
    this.stage = new CocoStage(canvas, { yaw: -0.42, pitch: 0.2, dist: 1.27, lookY: 0.163, need: 1.42, shift: [-0.05, 0] });
    for (const m of [this.body, this.stand]) { m.castShadow = m.receiveShadow = true; }
    this.thing.add(this.body);
    this.thing.visible = this.stand.visible = false;   // how large it is, the model says (below)
    const strip = new THREE.Mesh(new THREE.PlaneGeometry((WINDOW.far - WINDOW.near) / 1000, 0.17).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x14191d, toneMapped: false }));
    strip.position.set((WINDOW.near + WINDOW.far) / 2000, 0.0006, 0);
    this.stage.table.add(this.thing, this.stand, strip);
  }
  set(answer: Answer, colour: number, height: number) {
    this.answer = answer; this.height = height;
    this.body.scale.set(answer.width / 2, answer.tall, answer.width / 2); this.thing.visible = true;
    (this.body.material as THREE.MeshStandardMaterial).color.setHex(colour);
    this.stand.visible = height > 0.001;
    this.stand.scale.y = Math.max(0.001, height);
    this.stand.position.set(answer.ahead, height / 2, 0);
    this.show(0);
  }
  /** `t`: tenths of a second into the pick */
  show(t: number) {
    const a = this.answer;
    if (!a) return;
    const f = a.frames, i = Math.min(f.length - 1, Math.floor(t)), now = f[i], next = f[Math.min(f.length - 1, i + 1)], k = t - Math.floor(t);
    this.thing.position.set(a.ahead, this.height + a.tall / 2, 0); this.thing.rotation.z = 0;
    if (!now || t <= REST) { this.stage.setPose(POSES.up, [0.5, -0.5]); return; }
    const mix = (n: 0 | 1 | 2 | 3) => now[n] + (next[n] - now[n]) * k, arm = [mix(0), mix(1)] as const, held = f.findIndex((x) => x[4] === 1);
    if (held >= 0 && i >= held) {   // the magnet holds it: it goes where the forearm goes
      const from = pinch(f[held][0], f[held][1]), to = pinch(...arm), turn = to.angle - from.angle, dx = a.ahead - from.x, dz = this.height + a.tall / 2 - from.z;
      this.thing.position.set(to.x + dx * Math.cos(turn) - dz * Math.sin(turn), to.z + dx * Math.sin(turn) + dz * Math.cos(turn), 0);
      this.thing.rotation.z = turn;
    }
    this.stage.setPose(arm, [mix(2), mix(3)]);
  }
}

/** Why not, in words; `strip`: whether the picture shows the strip on the floor (it does not where a browser has no 3D). */
export const why = (reason: string, strip = true): string => (reason === 'outside_window' && !strip
  ? `COCO stands in the wrong place. The middle of the object has to be in a strip of the floor that is ${wide} millimetres wide.` : WHY[reason]);
const WHY: Record<string, string> = {
  too_wide: 'It is too wide. The widest thing these fingers have ever held is 32 millimetres across.',
  out_of_reach: 'The arm can’t get its fingers there. It bends only at the shoulder and the elbow.',
  not_magnetic: 'The fingers could close round it. But they only guide: a magnet does the holding, and it doesn’t hold plastic.',
  outside_window: `COCO stands in the wrong place. The middle of the object has to be in the black strip on the floor, ${wide} millimetres wide.`,
};

function Watch() {
  const { info, end, told } = useChapter(), [near, seen] = useSeen<HTMLDivElement>('400px 0px');
  const [asked] = useState(() => setupOf('grasping')), [item, setItem] = useState<Item>(asked?.item ?? 'canister'), [offset, setOffset] = useState(asked?.offset ?? 0), [height, setHeight] = useState(asked?.height ?? 0);
  const { data, fresh, trouble, again } = useModel('pick', seen ? { item, offset, height: height / 100 } : null);
  const canvas = useRef<HTMLCanvasElement>(null), table = useRef<Table | null>(null), [ready, setReady] = useState(false), [flat, setFlat] = useState(false), [going, setGoing] = useState(false), [held, setHeld] = useState(false);
  const colour = ITEMS.find((i) => i.id === item)!.colour;
  useEffect(() => {
    if (!seen) return;
    let t: Table;
    try { t = table.current = new Table(canvas.current!); } catch { setFlat(true); return; }
    t.stage.load(`${BASE}assets3d/coco.glb`).then(() => setReady(true), () => setFlat(true));
    const size = new ResizeObserver(() => t.stage.resize());
    size.observe(canvas.current!);
    return () => { size.disconnect(); t.stage.dispose(); table.current = null; setReady(false); };
  }, [seen]);
  // the flat picture too: a new choice is not yet held
  useEffect(() => { if (data) { setGoing(false); setHeld(false); if (ready) table.current?.set(data, colour, height / 100); } }, [ready, data, colour]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!going || !data) return;
    const last = data.frames.length - 1;
    const done = () => { setGoing(false); setHeld(true); finish(info.id); if (!told) end(); };
    if (reducedMotion()) { table.current?.show(last); done(); return; }
    let raf = 0; const from = performance.now(), step = (now: number) => { const t = Math.min(last, REST + (now - from) / 100); table.current?.show(t); if (t < last) raf = requestAnimationFrame(step); else done(); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [going]);   // eslint-disable-line react-hooks/exhaustive-deps
  const can = Boolean(fresh && data && !data.reasons.length), says = !data ? '' : data.reasons.length ? data.reasons.map((r) => why(r, !flat)).join(' ') : held ? 'Got it. The fingers have centred it, and the magnet holds it.' : 'It is narrow enough, it is made of steel, and it stands in the right place.';
  return <Band id="watch" lead="This is COCO’s own arm. Choose something, move it about, and see whether COCO can pick it up." foot={<>
    <Told before={flat ? `The middle of the object has to be in a strip of the floor that is ${wide} millimetres wide.` : `The black strip on the floor is ${wide} millimetres wide. The middle of the object has to be in it.`}>COCO has to park to within a few millimetres.</Told>
    <div>
      <p>COCO doesn’t just try. It checks four things first: is the object narrow enough, will the magnet hold it, can the arm reach it, and is it in the right place? If one answer is no, the arm doesn’t move.</p>
      <p className="lesson-source">The arm moves as COCO’s model works it out, with the same limits as in Gazebo. The model leaves out weight and friction.</p>
    </div>
  </>}>
    <div className="lesson-live" ref={near} data-model="" data-ready={ready && fresh ? '' : undefined}>
      <div className="grasp-stage">
        {flat ? <img src={`${BASE}learn/grasping.webp`} alt="COCO’s arm above a steel can" /> : <canvas ref={canvas} role="img" aria-label={`COCO from the side, with ${ITEMS.find((i) => i.id === item)!.name.toLowerCase()} in front of it. ${says}`} />}
      </div>
      <div>
        <Pick name="What should COCO pick up?" value={item} onPick={setItem} testid="item" of={ITEMS} />
        <div className="grasp-dials">
          <Dial name="Nearer or farther" value={offset} min={-20} max={20} step={1} shown={`${offset > 0 ? '+' : ''}${offset} mm`} ends={['nearer', 'farther']} onChange={setOffset} testid="offset" />
          <Dial name="Put it higher" value={height} min={0} max={30} step={1} shown={`${height} cm`} onChange={setHeight} testid="height" />
        </div>
        <div className="lesson-now"><p role="status" data-testid="grasp-says">{trouble ? <>{trouble} <button type="button" className="miss-again" onClick={again}>Try again</button></> : says}</p>{flat && <p>Your browser could not draw the arm here, so the picture stands still and always shows a steel can. What it says here is right all the same.</p>}</div>
        <button type="button" className="cl-btn" data-testid="grasp-go" aria-disabled={!can || going ? true : undefined} onClick={() => { if (!can || going) return; if (flat) { setHeld(true); finish(info.id); if (!told) end(); } else { setHeld(false); setGoing(true); } }}>{going ? 'Picking it up' : held ? 'Pick it up again' : 'Pick it up'}</button>
      </div>
    </div>
  </Band>;
}

/** Where Nav2 says "arrived", and where the gripper needs COCO to be, on one scale. */
export const ARRIVED = 250;
function SizeFigure() {
  const view: View = useMemo(() => ({ x: -0.32, y: -0.325, w: 0.64, h: 0.62 }), []);
  return <figure className="lesson-side">
    <Scene view={view} says={`Two sizes on one scale: a circle of ${ARRIVED / 10} centimetres around the goal, where Nav2 says that COCO has arrived, and a strip ${wide} millimetres wide.`} draw={(s) => {
      s.dot([0, 0], (ARRIVED / 1000) * s.metre, css(s.colours.near));
      s.box([-0.00275, -0.1, 0.0055, 0.2], s.colours.ink);
      s.word('Nav2 says “arrived”', [0, 0.18], 'center', { colour: s.colours.quiet }); s.word('anywhere in here', [0, 0.18], 'center', { colour: s.colours.quiet, by: [0, 17] });
      s.word(`${wide} mm`, [0.012, 0], 'left', { by: [4, 0] });
      s.line([[-ARRIVED / 1000, -0.27], [ARRIVED / 1000, -0.27]], [[1, s.colours.ink]]); for (const x of [-ARRIVED / 1000, ARRIVED / 1000]) s.line([[x, -0.277], [x, -0.263]], [[1, s.colours.ink]]);
      s.word('50 cm', [0, -0.27], 'center', { by: [0, 12] });
    }} />
    <figcaption>How close to its goal COCO has to stop when it drives somewhere, and how precisely it has to park to pick something up.</figcaption>
  </figure>;
}

/** What this page says about the tests in Gazebo (docs/data/c2m4_benchmark.csv, c2m4_grasp.csv, C2-NAV.49_RESULTS.md). */
export const TESTS = { places: 60, usually: 1.4, worst: 2.4, picks: 8, fetches: 12 } as const;

export default function Grasp({ at }: { at?: string | null }) {
  return <Chapter id="grasping" at={at} on="Try four objects"
    ask={{ title: 'COCO has driven up to a can. How precisely does it have to park for the arm to pick it up?', answer: 1, order: [2, 0, 1, 3], options: [
      { says: 'To within ten centimetres', chose: 'You said ten centimetres.', why: 'A human arm would make up for that. COCO’s arm has only two joints that reach, and with them it gets to the can from one place only.' },
      { says: 'To within a few millimetres', chose: 'You were right.', why: 'With only two joints to reach with, the arm gets to the can from one place only. A little nearer and it would hit COCO’s own body, a little farther and it is too short.' },
      { says: 'It doesn’t matter, the arm will reach it anyway', chose: 'You said that it doesn’t matter.', why: 'The arm is 24 centimetres long. And it moves only up, down, forwards and back.' },
      { says: 'To within a hair’s breadth', chose: 'You said a hair’s breadth.', why: 'It is not quite as bad as that: a hair is a tenth of a millimetre, and COCO has five and a half.' },
    ] }}
    rest={<>
      <Watch />
      <Parts>
        <Part id="why">
          <p>COCO’s arm has a shoulder and an elbow, and both bend in the same plane. It can’t reach to the side. So before the arm can do anything, the wheels have to put COCO in exactly the right spot.</p>
          <p>If the can is less than <Shown file="coco_config/coco_config/robot.py">{WINDOW.near}&nbsp;millimetres</Shown> in front of COCO’s middle, the forearm would hit the robot itself. At more than {WINDOW.far}, it is too short. That leaves {wide}&nbsp;millimetres.</p>
          <SizeFigure />
          <p>The program that drives COCO across the building calls it a success when it is within 25&nbsp;centimetres of its goal. For the last bit another one takes over. It looks at the can with the camera, turns COCO towards it, and creeps up to it very slowly.</p>
        </Part>
        <Part id="ros2">
          <p>All this runs on COCO’s real software in Gazebo. In {TESTS.places} tests the camera was <Shown file="docs/data/c2m4_benchmark.csv">{TESTS.worst}&nbsp;millimetres off</Shown> at worst, and usually {TESTS.usually}. That is just good enough. In {TESTS.picks} out of {TESTS.picks} tries, <Shown file="docs/data/c2m4_grasp.csv">the arm lifted the rod</Shown>.</p>
          <p>Planning the arm’s path is the job of MoveIt, which is to arms what Nav2 is to wheels. And when COCO did the whole job, driving there, picking up a rod and bringing it back, it <Shown file="docs/agents/C2-NAV.49_RESULTS.md">did it {TESTS.fetches} times out of {TESTS.fetches}</Shown>.</p>
        </Part>
        <End />
      </Parts>
    </>}>
    <p>Driving to a shelf is only half the job. COCO is there to fetch things, and for that it has a small arm with two fingers and a magnet.</p>
    <p>The fingers close round a can and push it into the middle. Then the magnet holds it.</p>
  </Chapter>;
}
