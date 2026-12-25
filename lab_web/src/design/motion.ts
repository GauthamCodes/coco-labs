// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { reducedMotion } from '../prefs';

/** Says on the page whether things may move: the reader's own setting, or else the system's (design.css reads it). */
export function applyMotion() { document.documentElement.dataset.motion = reducedMotion() ? 'reduced' : 'normal'; }
