// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import type { RunRecord } from './pool';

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
    <button onClick={() => void explain()} disabled={busy}>{busy ? 'Checking the recorded decisions…' : 'Why did it fail?'}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
  const evidence = finding.facts;
  return <div data-testid="failure-reason" data-cause={finding.cause} aria-live="polite">
    <strong>{CAUSES[finding.cause]}</strong>
    <p>MODEL · {finding.tick === null ? 'Search result' : 'Tick ' + finding.tick} · {finding.method} reported {finding.status.replaceAll('_', ' ')}.</p>
    {finding.steps.map((step, i) => <p key={i}>
      {finding.steps.length > 1 && <>Robot {i + 1} at tick {step.tick}. </>}
      {step.scan_min_m === null ? 'No valid range reading was recorded. ' : <>Nearest finite range reading {num(step.scan_min_m)} m ({step.scan_count} valid readings). </>}
      {step.planner_statuses.length > 0 && <>Planner {step.planner_statuses.join(', ')}. </>}
      {step.controller_status && <>Last steering decision {step.controller_status.replaceAll('_', ' ')}. </>}
      {step.requested_velocity && <>Last steering request {num(step.requested_velocity[0])} m/s, {num(step.requested_velocity[1])} rad/s. </>}
      Recorded velocity {num(step.velocity[0])} m/s, {num(step.velocity[1])} rad/s.
    </p>)}
    {evidence.last_plan && !finding.steps.some(s => s.planner_statuses.length) &&
      <p>Last plan at tick {evidence.last_plan.tick} reported {evidence.last_plan.statuses.join(', ')}.</p>}
    {evidence.tick_limit !== undefined && <p>Time limit {evidence.tick_limit} ticks.</p>}
    {evidence.endpoint_cost?.cell && <p>{evidence.endpoint_cost.endpoint === 'goal' ? 'Goal' : 'Start'} cell {evidence.endpoint_cost.cell.join(', ')}.
      Combined cost {evidence.endpoint_cost.combined}, including static cost {evidence.endpoint_cost.static} and safety margin cost {evidence.endpoint_cost.inflation}.</p>}
    {evidence.path_without_inflation && <p>The same map has a route when the safety margin is removed.</p>}
    {finding.cause === 'oscillation' && <p>{evidence.steering_reversals} reversals in the final progress window.
      Maximum displacement {num(evidence.progress_window_displacement_m!)} m.</p>}
    {finding.cause === 'turning_in_place' && <p>For {evidence.rotation_only_cycles} consecutive decisions,
      the controller scored turning in place better than every usable forward option. The robot did not move forward.</p>}
    {evidence.initial_pose_error && evidence.final_pose_error && <p>
      Position error {num(evidence.initial_pose_error[0])} → {num(evidence.final_pose_error[0])} m.
      Heading error {num(evidence.initial_pose_error[1])} → {num(evidence.final_pose_error[1])} rad.
    </p>}
  </div>;
}
