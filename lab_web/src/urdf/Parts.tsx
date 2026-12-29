// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: a robot's parts as a list. Pressing one opens it in its place: how it moves, what it weighs, what shape it has,
 * and, for COCO, the change that belongs to it. The joints' long names are inside; one switch shows them all.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type JSX } from 'react';
import { movable, stops, treeOf, type Joint, type Link, type Robot } from './model';
import { tyreOf, WHEEL_LIMITS } from './edit';
import { cm, HOW, isWheel, many, mass, place, plainName, shapes, vector } from './words';

// (limits the wrong way round are swapped, as Gazebo does)
const range = (j: Joint): [number, number] => (j.type === 'continuous' || !j.limit ? [-Math.PI, Math.PI] : stops(j.limit));
const done = (v: number, lo: number, hi: number) => ({ '--done': `${Math.min(100, Math.max(0, (100 * (v - lo)) / (hi - lo)))}%` }) as CSSProperties;

function JointSlider({ joint: j, name, value, onJoint, testid }: { joint: Joint; name: string; value: number; onJoint: (joint: string, v: number) => void; testid: string }) {
  const [lo, hi] = range(j);
  // (a hair less than a 400th, or rounding leaves the last step out and the joint stops short of its end)
  return <label className="ur-slider"><span>{name}</span>
    <input type="range" min={lo} max={hi} step={((hi - lo) / 400) * (1 - 1e-9)} value={value} style={done(value, lo, hi)} aria-valuetext={place(j, value)} onChange={(e) => onJoint(j.name, Number(e.target.value))} data-testid={testid} />
    <output>{place(j, value)}</output></label>;
}

export interface PartsProps {
  robot: Robot; coco: boolean; values: Record<string, number>; open: string | null;
  /** set when a part opens and the page must not move for it */
  still: { current: boolean };
  onOpen: (link: string | null) => void; onJoint: (joint: string, v: number) => void; onLine: (line: number) => void;
  /** COCO only: the changes that belong to a part */
  edits: { wheels: (radius: number) => void; arm: () => void; mount: () => void } | null;
}

export function Parts({ robot, coco, values, open, still, onOpen, onJoint, onLine, edits }: PartsProps) {
  const [joints, setJoints] = useState(false), kids = useMemo(() => treeOf(robot), [robot]), moving = movable(robot), list = useRef<HTMLUListElement>(null);
  // a part that was pressed on the robot comes into sight here
  useEffect(() => { if (open && !still.current) list.current?.querySelector('[aria-expanded=true]')?.parentElement?.scrollIntoView({ block: 'nearest' }); still.current = false; }, [open, still]);
  const row = (link: Link, joint: Joint | null, deep: number): JSX.Element => {
    const plain = plainName(link.name, coco), on = open === link.name, below = kids.get(link.name) ?? [];
    return <li key={link.name}>
      {joints && joint && <button type="button" className="ur-joint" onClick={() => onOpen(link.name)} data-testid={`urdf-joint-${joint.name}`}><code>{joint.name}</code></button>}
      <button type="button" className="ur-part" aria-expanded={on} data-bare={!link.visuals.length || undefined} onClick={() => onOpen(on ? null : link.name)} data-testid={`urdf-link-${link.name}`}>
        {plain && <span>{plain}</span>}<code>{link.name}</code></button>
      {on && <Details key={link.name} link={link} joint={joint} deep={deep} value={joint ? values[joint.name] : undefined} onJoint={onJoint} onLine={onLine} edits={edits} />}
      {below.length > 0 && <ul>{below.map((j) => { const child = robot.links.find((l) => l.name === j.child); return child && row(child, j, deep + 1); })}</ul>}
    </li>;
  };
  const root = robot.links.find((l) => l.name === robot.root);
  return <>
    <h2><span>Parts</span> <small>{many(robot.links.length, 'part')}, {many(robot.joints.length, 'joint')}</small></h2>
    {root && <ul className="ur-list" ref={list}>{row(root, null, 0)}</ul>}
    {robot.joints.length > 0 && <button type="button" className="ur-quiet ur-names" aria-pressed={joints} onClick={() => setJoints(!joints)}>{joints ? 'Hide the joints’ names' : 'Show the joints’ names'}</button>}
    {moving.length > 0 && <details className="ur-all" data-testid="urdf-sliders"><summary>Move {moving.length === 1 ? 'the joint that can move' : `the ${moving.length} joints that can move`}</summary>
      {moving.map((j) => <JointSlider key={j.name} joint={j} name={plainName(j.child, coco) ?? j.name} value={values[j.name] ?? 0} onJoint={onJoint} testid={`urdf-all-${j.name}`} />)}
    </details>}
  </>;
}

function Details({ link, joint, deep, value, onJoint, onLine, edits }: { link: Link; joint: Joint | null; deep: number; value?: number; onJoint: PartsProps['onJoint']; onLine: PartsProps['onLine']; edits: PartsProps['edits'] }) {
  const line = (n: number) => <button type="button" className="tl-plain" onClick={() => onLine(n)}>line {n}</button>;
  const wheel = edits && isWheel(link.name) ? tyreOf(link) : null, i = link.inertial, unit = joint?.type === 'prismatic' ? ['m', 'N', 'm/s'] : ['rad', 'N·m', 'rad/s'];
  return <div className="ur-details" style={{ '--deep': deep } as CSSProperties} data-testid="urdf-inspect">
    {joint && value !== undefined && <JointSlider joint={joint} name={joint.type === 'prismatic' ? 'Slide it' : 'Turn it'} value={value} onJoint={onJoint} testid={`urdf-slider-${joint.name}`} />}
    {wheel && <label className="ur-slider"><span>Radius of all four wheels</span>
      <input type="range" min={WHEEL_LIMITS[0]} max={WHEEL_LIMITS[1]} step={0.0005} value={wheel.radius} style={done(wheel.radius, ...WHEEL_LIMITS)} aria-valuetext={`${cm(wheel.radius)} cm`} onChange={(e) => edits!.wheels(Number(e.target.value))} data-testid="urdf-wheel" />
      <output>{cm(wheel.radius)} cm</output></label>}
    {edits && link.name === 'm_link2' && <button type="button" className="cl-btn cl-btn--line" onClick={edits.arm} data-testid="urdf-extend-arm">Make it 5 cm longer</button>}
    {edits && link.name === 'chassis_link' && <button type="button" className="cl-btn cl-btn--line" onClick={edits.mount} data-testid="urdf-add-mount">Add a sensor plate</button>}
    <dl>
      {!link.visuals.length && !link.collisions.length && <div className="ur-point"><dt>What it is</dt><dd>{i && i.mass > 0 ? 'It has a mass and no shape: there is nothing to see or to bump into.' : 'A point without a body: a place to measure from.'}</dd></div>}
      {joint && <div><dt>Its joint</dt><dd><code>{joint.name}</code> <span>{HOW[joint.type]}{joint.mimic ? `, together with ${joint.mimic}` : ''}</span></dd></div>}
      {i && <div><dt>Mass</dt><dd>{mass(i.mass)}</dd></div>}
      {link.visuals.length > 0 && <div><dt>Shape</dt><dd>{shapes(link.visuals)}</dd></div>}
      {(link.visuals.length > 0 || link.collisions.length > 0) && <div><dt>Collision shape</dt><dd>{shapes(link.collisions)}</dd></div>}
      <div><dt>In the file</dt><dd>{line(link.line)}{joint && <>, its joint {line(joint.line)}</>}</dd></div>
    </dl>
    {(i || joint) && <details><summary>More numbers</summary><dl>
      {i && <div><dt>Inertia, kg·m²</dt><dd>{(['ixx', 'iyy', 'izz'] as const).map((k) => <span key={k}>{k} {i.inertia[k].toExponential(2)}</span>)}</dd></div>}
      {joint && <><div><dt>Joint type</dt><dd><code>{joint.type}</code></dd></div><div><dt>Placed at, m</dt><dd>{vector(joint.origin.xyz)}</dd></div><div><dt>Turned by, rad</dt><dd>{vector(joint.origin.rpy)}</dd></div></>}
      {joint && joint.type !== 'fixed' && <div><dt>Axis</dt><dd>{vector(joint.axis)}</dd></div>}
      {joint?.limit && joint.type !== 'continuous' && <div><dt>Limits</dt><dd>{joint.limit.lower} to {joint.limit.upper} {unit[0]}</dd></div>}
      {joint?.limit && <><div><dt>Strongest</dt><dd>{joint.limit.effort} {unit[1]}</dd></div><div><dt>Fastest</dt><dd>{joint.limit.velocity} {unit[2]}</dd></div></>}
    </dl></details>}
  </div>;
}
