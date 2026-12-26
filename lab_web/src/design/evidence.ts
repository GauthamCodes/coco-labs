// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * What drives COCO on a screen (AGENTS.md, "Evidence classes"): COCO's browser model, a recording of its ROS 2 software in
 * Gazebo, the same running now here or on a server, or a visitor's own ROS 2. A page where that begins and ends says so
 * (`setLive`); the one label in its head follows (EvidenceLabel.tsx, Runs).
 */
import { useSyncExternalStore } from 'react';

export type Evidence = 'MODEL' | 'STACK' | 'LIVE' | 'REMOTE' | 'EXTERNAL';

let live: Evidence | null = null;
const told = new Set<() => void>();
export function setLive(now: Evidence | null) { if (now === live) return; live = now; told.forEach((f) => f()); }
export const useLive = () => useSyncExternalStore((f) => { told.add(f); return () => told.delete(f); }, () => live, () => null);
