// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import type { RunRecord } from './pool';
import { label } from './spec';

const CAUSES = {
  blocked_by_inflation: 'Blocked by the safety margin around an obstacle',
  oscillation: 'Repeated steering reversals without progress',
  turning_in_place: 'The controller kept turning in place',
  localisation_divergence: 'The estimated position drifted out of tolerance',
  deadlock: 'The robots were waiting for each other',
  goal_in_lethal_cost: 'The goal was in a blocked cell',
  timeout: 'The run reached its time limit',
  unknown: 'Cause unknown',
} as const;

export interface Diagnosis {
  version: 1;
  cause: keyof typeof CAUSES;
  tick: number | null;
  status: string;
  method: string;
  chain: string;
  steps: {
    tick: number;
    scan_min_m: number | null;
    scan_count: number;
    velocity: [number, number];
    requested_velocity: [number, number] | null;
    controller_status: string | null;
    planner_statuses: string[];
  }[];
  facts: {
    endpoint_cost?: { endpoint: string; cell: [number, number] | null; static?: number; inflation?: number; combined?: number };
    initial_pose_error?: [number, number];
    final_pose_error?: [number, number];
    progress_window_displacement_m?: number;
    steering_reversals?: number;
    rotation_only_cycles?: number;
    fleet_wait_cycle?: boolean;
    path_without_inflation?: boolean;
    last_plan?: { tick: number; statuses: string[] };
    tick_limit?: number;
  };
}

export type DiagnoseRun = (run: RunRecord) => Promise<Diagnosis>;
const num = (v: number) => Number(v.toPrecision(4));
const at = (tick: number) => `${(tick * .1).toFixed(1)} s`, plain = (status: string) => status.replaceAll('_', ' ');

/** Why one run failed: it is driven again and must match, then its last decisions are put in words. */
export function FailureReason({ run, diagnose }: { run: RunRecord; diagnose: DiagnoseRun }) {
  const [finding, setFinding] = useState<Diagnosis | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const explain = async () => {
    setError(''); setBusy(true);
    try {
      const computed = await diagnose(run);
      if (computed.chain !== run.chain || computed.version !== 1) throw new Error('The replay did not match this failed run.');
      setFinding(computed);
    } catch (e) { setError(String((e as Error).message)); }
    finally { setBusy(false); }
  };
  if (!finding) return <div>
    <button type="button" className="tl-plain" onClick={() => void explain()} disabled={busy}>{busy ? 'Looking at its last decisions…' : 'Why did it fail?'}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
  const evidence = finding.facts;
  return <div data-testid="failure-reason" data-cause={finding.cause} aria-live="polite">
    <strong>{CAUSES[finding.cause]}</strong>
    <p>{finding.tick !== null && `After ${at(finding.tick)} `}{label(finding.method)} reported “{plain(finding.status)}”.</p>
    {finding.steps.map((step, i) => <p key={i}>
      {finding.steps.length > 1 && <>COCO {i + 1}, after {at(step.tick)}: </>}
      {step.scan_min_m === null ? 'The laser had no reading. ' : <>The nearest thing the laser saw was {num(step.scan_min_m)} m away ({step.scan_count} readings). </>}
      {step.planner_statuses.length > 0 && <>The planner said “{step.planner_statuses.map(plain).join('”, “')}”. </>}
      {step.controller_status && <>The last steering decision was “{plain(step.controller_status)}”. </>}
      {step.requested_velocity && <>It asked for {num(step.requested_velocity[0])} m/s and a turn of {num(step.requested_velocity[1])} rad/s. </>}
      COCO drove at {num(step.velocity[0])} m/s and turned at {num(step.velocity[1])} rad/s.
    </p>)}
    {evidence.last_plan && !finding.steps.some(s => s.planner_statuses.length) &&
      <p>The last plan, after {at(evidence.last_plan.tick)}, said “{evidence.last_plan.statuses.map(plain).join('”, “')}”.</p>}
    {evidence.tick_limit !== undefined && <p>A run may take {at(evidence.tick_limit)}.</p>}
    {evidence.endpoint_cost?.cell && <p>The {evidence.endpoint_cost.endpoint === 'goal' ? 'goal' : 'start'} is on square {evidence.endpoint_cost.cell.join(', ')}. It costs {evidence.endpoint_cost.combined} in all:
      {' '}{evidence.endpoint_cost.static} for what stands there, {evidence.endpoint_cost.inflation} for the safety margin.</p>}
    {evidence.path_without_inflation && <p>On the same map there is a way when the safety margin is taken away.</p>}
    {finding.cause === 'oscillation' && <p>Before it gave up, it turned the other way {evidence.steering_reversals} times and got no further than {num(evidence.progress_window_displacement_m!)} m.</p>}
    {finding.cause === 'turning_in_place' && <p>For {evidence.rotation_only_cycles} decisions in a row it found turning on the spot better than every way forward that was free. So COCO never drove ahead.</p>}
    {evidence.initial_pose_error && evidence.final_pose_error && [...evidence.initial_pose_error, ...evidence.final_pose_error].some(Boolean) && <p>
      COCO’s idea of where it is was {num(evidence.initial_pose_error[0])} m off at the start and {num(evidence.final_pose_error[0])} m at the end;
      its heading {num(evidence.initial_pose_error[1])} rad, then {num(evidence.final_pose_error[1])} rad.
    </p>}
  </div>;
}
