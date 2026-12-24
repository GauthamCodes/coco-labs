// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/** What an address asks of the viewer (?view=arena): `cfg` lines are settings of the model, which refuses a key that it does not know. */

/** What a lesson of the course (or a mission's beat) opens the viewer with. */
export interface ArenaLink {
  lens?: string;
  level?: string;
  replay?: string;
  cfg?: string[];
  /** M4.8: the camera the beat opens in (follow, orbit, robot_eye, topdown; Inspect is always topdown) */
  camera?: string;
  /** M3.4: a Case File, opened at `tick` (paused there): the tick of `moment`, derived and checked */
  casefile?: string;
  moment?: 'divergence' | 'refusal';
  tick?: number;
}

const CFG = /^[a-z_]+(\.[a-z_]+)+=[A-Za-z0-9_.,+-]{1,64}$/;
const MAX_CFG = 12;

/** The `cfg` lines of an Arena URL that have a config's form (at most 12). */
export function cfgFromParams(params: URLSearchParams): string[] {
  return params.getAll('cfg').filter((c) => CFG.test(c)).slice(0, MAX_CFG);
}
