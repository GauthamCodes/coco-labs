// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * What we measured of how the browser model differs from ROS 2 (M2.9). The text is the site's generated/fidelity.json,
 * made at build from the committed measurement (lab_web/tools/fidelity.py), never typed here.
 */

import { useEffect, useState } from 'react';

import { REPO_BLOB_URL } from '../../site.config';

/** The whole report. */
export const GAPS_HREF = `${REPO_BLOB_URL}docs/v2/FIDELITY_v1.md`;

export interface Gap { title: string; text: string; anchor: string }
export type Gaps = Record<string, Gap>;

let cached: Promise<Gaps> | null = null;

/** The chips' text, fetched once per page. */
export function loadGaps(base: string): Promise<Gaps> {
  cached ??= fetch(`${base}generated/fidelity.json`, { credentials: 'omit' })
    .then((r) => (r.ok ? r.json() : { gaps: {} })).then((j) => j.gaps as Gaps).catch(() => ({}));
  return cached;
}

export function useGaps(base: string): Gaps {
  const [g, setG] = useState<Gaps>({});
  useEffect(() => { void loadGaps(base).then(setG); }, [base]);
  return g;
}
