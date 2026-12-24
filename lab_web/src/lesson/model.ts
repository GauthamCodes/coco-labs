// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: asking COCO's model for a chapter's scene (model.py). The model runs in a worker of its own; while it works on one
 * request, only the newest of the later ones is kept, so a slider or a drag is never far behind.
 */
import { useEffect, useRef, useState } from 'react';
import type { FromWorker, LessonRequest } from '../arena/protocol';
import { claimWarmWorker } from '../arena/worker_pool';
import { pinnedBase, workerPathsReady } from '../offline/updates';
import type { Pose, XY } from './Scene';

export type Cell = [column: number, row: number];
export interface Search { seen: XY[]; path: XY[]; metres: number | null }
/** The three floors with mud on them. */
export type Field = 'two-fields' | 'bog' | 'mud-field';
export type Method = 'bfs' | 'dijkstra' | 'astar' | 'theta' | 'rrt';
/** Every scene: what the page sends, and what it gets. */
export interface Scenes {
  wheels: { in: { left: number; right: number; noise: number }; out: { truth: Pose[]; says: Pose[]; speed: number; turn: number; off: number; left: number; right: number } };
  laser: { in: { x: number; y: number; heading: number; range: number; noise: number; dropout: number }; out: { blocked: true } | { blocked: false; from: XY; angles: number[]; range: number; true: (number | null)[]; got: (number | null)[] } };
  scans: { in: { stops: Cell[] | null }; /** `map`: a digit for each of its squares, the north row first: 0 free, 1 a wall, 2 not seen; `floor`: the share of the room's floor on it */
    out: { frames: { stop: Cell; way: Cell[]; map: string; open: Cell[]; edges: Cell[]; floor: number; done: boolean }[] } };
  hand: { in: { picks: Cell[] }; /** `waiting`: column, row, the steps so far and the guess; the smallest sum first. `path` is empty until the goal has been checked */
    out: { waiting: [number, number, number, number][]; path: Cell[]; cost: number | null; dijkstra: number; floor: number } };
  mud: { in: { field: Field; path: Cell[] }; /** `step`: how many times as much a step into each kind of mud costs */ out: { cost: number; cheapest: number; best: Cell[]; step: Record<string, number> } };
  paths: { in: { goal: Cell; walls: Cell[] }; out: Record<Method, Search> };
  moves: { in: { crate: boolean }; out: { pose: Pose; path: XY[]; chosen: XY[]; free: XY[][]; touching: XY[][] } };
  push: { in: { kp: number; ki: number; kd: number }; out: { line: XY[]; over: number; settled: number | null } };
  repair: { in: { crate: Cell[] }; out: { plan: Cell[]; first: number; again?: { seen: Cell[]; path: Cell[]; cost: number | null }; repair?: { seen: Cell[]; path: Cell[]; cost: number | null } } };
  pick: { in: { item: 'canister' | 'paint_tin' | 'low_tin' | 'plastic_bottle'; offset: number; height: number }; /** `frames`: ten a second, shoulder, elbow, both fingers and the magnet */ out: { ahead: number; width: number; tall: number; near: number; far: number; reasons: string[]; frames: [number, number, number, number, number][] } };
}
export type Kind = keyof Scenes;

/** `data`: the newest answer. `fresh`: it belongs to what was asked last. Without `asked` the model is not started. */
export function useModel<K extends Kind>(kind: K, asked: Scenes[K]['in'] | null) {
  const options = asked && JSON.stringify(asked), wanted = useRef(options), send = useRef<(() => void) | null>(null);
  const [got, setGot] = useState<{ options: string; data: Scenes[K]['out'] } | null>(null);
  const [trouble, setTrouble] = useState(''), [attempt, setAttempt] = useState(0);
  const on = options !== null;
  useEffect(() => {
    if (!on) return;
    let worker: Worker | undefined, closed = false, sent: string | null = null, busy = false, id = 0;
    const fail = (text: string) => { busy = false; if (!closed) setTrouble(text); };
    send.current = () => {
      if (!worker || busy || sent === wanted.current || wanted.current === null) return;
      sent = wanted.current; busy = true;
      const base = pinnedBase(), message: LessonRequest = { type: 'lesson', id: ++id, kind, options: sent, assetsBase: `${base}generated/`, pyodideBase: `${base}generated/pyodide/` };
      worker.postMessage(message);
    };
    const start = async () => {
      if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') { fail('This browser cannot run COCO’s model.'); return; }
      await workerPathsReady();
      if (closed) return;
      worker = claimWarmWorker(true);
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type !== 'lesson_done' || data.id !== id) return;
        busy = false;
        if (data.error || !data.result) { console.warn(`Learn, ${kind}: ${data.error}`); if (sent === wanted.current) fail('COCO’s model stopped.'); }
        else { setTrouble(''); setGot({ options: sent!, data: JSON.parse(data.result) as Scenes[K]['out'] }); }   // also an answer that is a little behind: it moves with the hand
        send.current?.();
      };
      worker.onerror = () => fail('COCO’s model stopped.');
      send.current?.();
    };
    void start().catch(() => fail('COCO’s model did not start. Check your connection.'));
    return () => { closed = true; send.current = null; worker?.terminate(); };
  }, [kind, attempt, on]);
  useEffect(() => { wanted.current = options; send.current?.(); }, [options]);
  return { data: got?.data, fresh: got !== null && got.options === options && !trouble, trouble, again: () => { setTrouble(''); setAttempt((n) => n + 1); } };
}
