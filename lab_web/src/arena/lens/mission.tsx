// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * COCO's job (M2.6): which step it is at, how likely the thing is in each bay, how wrong it is about its own place, and
 * the arm from the side: two links, two fingers, and the magnet, which is what holds. Everything is read from the
 * model's or the recording's batches (coco.mission.v1, coco.decide.v1, coco.arm.v1, coco.metrics.v1).
 */

import type { ArenaSession } from '../session';

type Num = ArrayLike<number>;
const S = 600; // px per metre in the inset

function ArmInset({ session, tick }: { session: ArenaSession; tick: number }) {
  const b = session.families.latest('coco.arm.state.v1', tick);
  const head = session.headers.get('coco.mission.fsm.header.v1');
  const params = (head?.params ?? {}) as Record<string, number>;
  const sx = Number(params['arm.shoulder_x'] ?? -0.075); const sz = Number(params['arm.shoulder_z'] ?? 0.1485);
  const tx = Number(params['arm.target_x'] ?? 0.152); const tz = Number(params['arm.target_z'] ?? 0.128);
  const g = (k: string, d = 0) => (b ? (b.columns[k] as Num)[0] : d);
  const ex = sx + g('elbow_x', 0.15); const ez = sz + g('elbow_z', 0);
  const px = sx + g('ee_x', 0.236); const pz = sz + g('ee_z', -0.002);
  const magnet = b ? Boolean((b.columns.magnet_on as ArrayLike<boolean | number>)[0]) : false;
  const holding = b ? Boolean((b.columns.holding as ArrayLike<boolean | number>)[0]) : false;
  const fingers = g('finger_left', 0.02);
  const X = (x: number) => 150 + x * S; const Z = (z: number) => 170 - z * S;
  // the fingers: two short strokes from the pinch, opened by the finger angle
  const f = 0.025;
  return (
    <figure className="in-arm"><svg data-testid="arm-inset" viewBox="0 0 320 180" role="img"
      aria-label={`Its arm from the side: ${b ? String((b.columns.phase as string[])[0]) : 'at rest'}`}>
      <rect className="arm-chassis" x={X(-0.15)} y={Z(0.12)} width={0.3 * S} height={0.09 * S} />
      <line className="arm-ground" x1={0} y1={Z(0)} x2={320} y2={Z(0)} />
      {!holding && <rect className="arm-target" x={X(tx - 0.014)} y={Z(tz + 0.03)} width={0.028 * S} height={0.06 * S} />}
      {holding && <rect className="arm-target" x={X(px - 0.014)} y={Z(pz + 0.03)} width={0.028 * S} height={0.06 * S} />}
      <line className="arm-link" x1={X(sx)} y1={Z(sz)} x2={X(ex)} y2={Z(ez)} />
      <line className="arm-link" x1={X(ex)} y1={Z(ez)} x2={X(px)} y2={Z(pz)} />
      <line className="arm-finger" x1={X(px)} y1={Z(pz)} x2={X(px + f * Math.sin(fingers))} y2={Z(pz - f)} />
      <line className="arm-finger" x1={X(px)} y1={Z(pz)} x2={X(px - f * Math.sin(fingers))} y2={Z(pz - f)} />
      <circle className={magnet ? 'arm-magnet on' : 'arm-magnet'} cx={X(px)} cy={Z(pz)} r={5} />
      <circle className="arm-joint" cx={X(sx)} cy={Z(sz)} r={4} />
      <circle className="arm-joint" cx={X(ex)} cy={Z(ez)} r={3} />
    </svg><figcaption>Its arm from the side. {holding ? 'The magnet holds the rod.' : magnet ? 'The magnet is on.' : 'The magnet is off.'}</figcaption></figure>
  );
}

/** What COCO does, for each step of the model's mission (coco_lab/mission_arena.py) and of the robot's (coco_mission/scripts/mission_states.py). */
const DOES: Record<string, string> = {
  idle: 'COCO waits.', localise: 'COCO works out where it is.', choose_bay: 'COCO chooses a bay.', go_to_bay: 'COCO drives to a bay.', detect: 'COCO looks for the rod.', grasp: 'COCO picks up the rod.', return: 'COCO drives home.',
  recover: 'COCO is stuck, so it backs up a little and asks for another path.', done: 'COCO is home with the rod.', failed: 'COCO gave up.',
  localize: 'COCO works out where it is.', navigate_to_ramp: 'COCO drives to the ramp of a bay.', align_for_climb: 'COCO lines up with the ramp.', climb: 'COCO drives up the ramp.', verify_climb: 'COCO checks that it is up.', search_target: 'COCO looks for the rod.',
  stow_arm: 'COCO folds its arm.', approach_target: 'COCO goes closer to the rod.', verify_grasp: 'COCO checks that it has the rod.', descend: 'COCO drives down the ramp.', return_home: 'COCO drives home.', place: 'COCO puts the rod down.', verify_placement: 'COCO checks that the rod stands there.',
  complete: 'COCO is home. The job is done.', recovery: 'Something went wrong. COCO stops and tries again.', relocalize: 'Its laser does not fit the map. COCO turns on the spot to find out where it is.', abort: 'COCO gave up.',
  select_search_region: 'COCO chooses the next bay.', survey_region: 'COCO looks round the bay.', mark_region_searched: 'It is not here. COCO crosses this bay off.', leave_region: 'COCO leaves the bay.',
};
/** The step in a sentence. The model says why it chose a bay: that is worth a second one. */
export function does(state: string, reason: string): string {
  const says = DOES[state.toLowerCase()] ?? `COCO: ${state.toLowerCase().replace(/_/g, ' ')}.`, bay = /^(.+) \(bay_\d\): expected ([\d.]+) m$/.exec(reason);
  return bay ? `COCO drives to ${bay[1].toLowerCase()}. In this order it expects to drive ${bay[2]} metres until it has the rod.` : says;
}

export function MissionPanel({ session, tick }: { session: ArenaSession; tick: number }) {
  const tr = session.families.latest('coco.mission.fsm.transition.v1', tick);
  const bel = session.families.latest('coco.decide.search.belief.v1', tick);
  const head = session.headers.get('coco.decide.search.header.v1');
  const ids = (head?.region_ids as string[] | undefined) ?? [];
  const params = (head?.params ?? {}) as Record<string, unknown>;
  const err = session.families.series('loc_error', tick).at(-1)?.value;
  // (how far off it reckons with is a filter's word: with none running, nobody says it)
  const sig = session.chosenAt('localise.filter', tick)?.value === 'off' ? undefined : session.families.series('loc_sigma', tick).at(-1)?.value;
  if (!tr) return <p className="in-mission" data-testid="mission-panel">COCO has no job yet.</p>;
  const last = (k: string) => (tr.columns[k] as string[]).at(-1) ?? '';
  return (
    <div className="in-mission" data-testid="mission-panel">
      <div>
        <p data-testid="mission-state" data-state={last('to_state')}>{does(last('to_state'), last('reason'))}</p>
        {bel && <dl data-testid="mission-belief" aria-label="How likely the rod is in each bay">{Array.from(bel.columns.probability as Num, (p, i) => <div key={ids[i] ?? i}><dt>{String(params[`${ids[i]}.label`] ?? ids[i].replace('bay_', 'Bay '))}</dt><dd><i style={{ width: `${Math.round(100 * p)}%` }} /><span>{Math.round(100 * p)} %</span></dd></div>)}</dl>}
        {err !== undefined && <p data-testid="mission-loc">{err < 0.005 ? 'The model tells COCO exactly where it is.' : <>COCO is {err.toFixed(2)} metres from where it believes it is. It cannot know that{sig !== undefined && `; it reckons with ${sig.toFixed(2)}`}.</>}</p>}
      </div>
      <ArmInset session={session} tick={tick} />
    </div>
  );
}
