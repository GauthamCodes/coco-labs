// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R6.B1: the fidelity knobs in the experiment builder, and their words on every result. Each knob is off
 * unless set; setting one changes the experiment's spec (its id and every run's chain), and the results name
 * them (coco_lab.experiments.fidelity_config validates; the Arena applies them: docs/v2/r6/R6_STATUS.md).
 */
import { KNOB_NAMES, type ExperimentSpec, type Fidelity } from './spec';
import { NumberIn } from './Typed';

export const ODOM_PRESETS: { id: string; label: string }[] = [
  { id: 'stack_uncalibrated', label: 'Gazebo, uncalibrated (turns 1.2029x, distance 0.9909x; measured over 40 runs)' },
  { id: 'stack_calibrated', label: 'Gazebo, calibrated (turns 0.9986x, distance 0.9913x; measured after calibration)' },
  { id: 'lab2_fit', label: "Lab 2's slip fit (the body turns 0.775 of the command)" },
];

const LABELS: Record<keyof Fidelity, string> = {
  lidar_dropout: 'LiDAR dropout', range_sigma: 'LiDAR range noise σ', odom_preset: 'odometry',
  cmd_latency: 'command latency', linear_accel: 'linear accel', angular_accel: 'angular accel',
};
const UNITS: Partial<Record<keyof Fidelity, string>> = {
  range_sigma: ' m', cmd_latency: ' ticks', linear_accel: ' m/s²', angular_accel: ' rad/s²',
};

/**
 * Set one knob (undefined clears it); no knob left = no `fidelity` at all (the spec as it was). A number that cannot be read yet
 * stays NaN, as everywhere else in the form: the planner refuses it, and the field keeps ".", so ".5" can be typed (QA 2026-12-29).
 */
export function setKnob(spec: ExperimentSpec, k: keyof Fidelity, v: number | string | undefined): ExperimentSpec {
  const f: Fidelity = { ...(spec.fidelity ?? {}) };
  if (v === undefined || v === '') delete f[k];
  else (f as Record<string, number | string>)[k] = v;
  const next = { ...spec };
  if (Object.keys(f).length) next.fidelity = f; else delete next.fidelity;
  return next;
}

/** A preset's name in words, without its measurements (QA 2026-12-29: results said "odometry stack_uncalibrated"). */
const odomName = (id: string) => ODOM_PRESETS.find((p) => p.id === id)?.label.replace(/ \(.*$/, '') ?? id;

/** The knobs in words, sorted by key ('' when none): shown on every result. */
export function fidelityText(f: Fidelity | undefined | null): string {
  if (!f) return '';
  return (Object.keys(f) as (keyof Fidelity)[]).sort()
    .map((k) => `${LABELS[k] ?? k} ${k === 'odom_preset' ? odomName(String(f[k])) : f[k]}${UNITS[k] ?? ''}`).join(' · ');
}

export function FidelityEditor({ spec, onSpec }: { spec: ExperimentSpec; onSpec: (s: ExperimentSpec) => void }) {
  const f = spec.fidelity ?? {}, set = Object.keys(f).length;
  const field = (k: Exclude<keyof Fidelity, 'odom_preset'>, name: string, hint: string, usual = 'off') =>
    <label className="cl-field">{name}<NumberIn placeholder={usual} value={f[k]} aria-describedby={`fid-${k}`} data-testid={`fid-${k}`} set={(v) => onSpec(setKnob(spec, k, v))} />
      <small id={`fid-${k}`}>{hint}</small></label>;
  return <details className="rs-fold wb-fidelity" data-testid="wb-fidelity" open={set > 0}>
    <summary>Make the robot less perfect</summary>
    <div className="tl-in">
      <p className="rs-note">Real sensors drop readings and real wheels answer late. Everything here is off until you set it.</p>
      <div className="tl-fields">
        {field('lidar_dropout', KNOB_NAMES.lidar_dropout, 'the share with no echo, 0 to 0.99')}
        {field('range_sigma', `${KNOB_NAMES.range_sigma} (m)`, 'standard deviation, 0 to 1')}
        {field('cmd_latency', `${KNOB_NAMES.cmd_latency} (steps of 0.1 s)`, '0 to 50')}
        <label className="cl-field">Wheel odometry<select data-testid="fid-odom_preset" value={f.odom_preset ?? ''} onChange={(e) => onSpec(setKnob(spec, 'odom_preset', e.target.value || undefined))}>
          <option value="">exact</option>
          {ODOM_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select></label>
        {field('linear_accel', `${KNOB_NAMES.linear_accel} (m/s²)`, 'empty is the robot’s own limit', 'its own')}
        {field('angular_accel', `${KNOB_NAMES.angular_accel} (rad/s²)`, 'empty is the robot’s own limit', 'its own')}
      </div>
    </div>
  </details>;
}
