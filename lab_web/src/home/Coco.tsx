// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: COCO on the first screen, from its own 3D file, to turn by hand. A still picture of the same view is painted
 * first, so nothing waits for 3D; it stays when the browser has no 3D or the visitor saves data.
 */
import { useEffect, useRef, useState } from 'react';
import type { CocoStage } from '../design/coco_stage';
import { savesData } from './useSeen';

const BASE = import.meta.env.BASE_URL;
/** The view, shared with the still (tools/v9/render_stills.mjs draws it with these numbers). */
export const HERO = { yaw: 0.62, pitch: 0.3, dist: 1.34, lookY: 0.112, wide: { shift: [0.17, 0] as const, need: 1.76 }, narrow: { shift: [0.015, 0] as const, need: 1.26 } };
const WIDE = '(min-width: 700px)';

export function Coco() {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), dims = useRef<HTMLDivElement>(null);
  const stage = useRef<CocoStage | null>(null);
  const [live, setLive] = useState(false);
  const [turned, setTurned] = useState(false);

  useEffect(() => {
    if (savesData()) return;
    let gone = false, size: ResizeObserver | null = null;
    const wide = matchMedia(WIDE);
    const place = () => stage.current?.frame(wide.matches ? HERO.wide : HERO.narrow);
    const start = async () => {
      try {
        const { CocoStage, POSES } = await import('../design/coco_stage');
        if (gone || !canvas.current) return;
        const { yaw, pitch, dist, lookY } = HERO;
        const s = new CocoStage(canvas.current, { yaw, pitch, dist, lookY, pose: POSES.lift, dims: dims.current, ...(wide.matches ? HERO.wide : HERO.narrow) });
        stage.current = s;
        await s.load(`${BASE}assets3d/robot_high.glb`);
        if (gone) return;
        size = new ResizeObserver(place);
        size.observe(host.current!);
        wide.addEventListener('change', place);
        setLive(true);
      } catch { stage.current?.dispose(); stage.current = null; }   // the still stays
    };
    // after the page has painted and settled
    const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200));
    const id = idle(() => void start(), { timeout: 1500 });
    return () => {
      gone = true; size?.disconnect(); wide.removeEventListener('change', place);
      (window.cancelIdleCallback ?? window.clearTimeout)(id as number);
      stage.current?.dispose(); stage.current = null;
    };
  }, []);

  // sideways turns COCO; up and down still scrolls the page (touch-action: pan-y)
  const drag = useRef<{ id: number; x: number; t: number; v: number } | null>(null);
  const RAD = 0.0085;
  return <div className="home-coco" ref={host} data-live={live || undefined} data-turned={turned || undefined}
    role="slider" tabIndex={live ? 0 : -1} aria-label="COCO, a four-wheeled robot with an orange arm, a gripper and a laser scanner on a mast. Left and right arrow keys turn it."
    aria-valuemin={-180} aria-valuemax={180} aria-valuenow={0} data-testid="home-coco"
    onKeyDown={(e) => {
      const s = stage.current, by = e.key === 'ArrowLeft' ? -0.26 : e.key === 'ArrowRight' ? 0.26 : 0;
      if (!s || !by) return;
      e.preventDefault(); s.turn(by); setTurned(true);
      const deg = Math.round(((s.yaw * 180 / Math.PI + 180) % 360 + 360) % 360 - 180);
      e.currentTarget.setAttribute('aria-valuenow', String(deg)); e.currentTarget.setAttribute('aria-valuetext', `turned ${deg} degrees`);
    }}
    onPointerDown={(e) => {
      if (!stage.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
      drag.current = { id: e.pointerId, x: e.clientX, t: e.timeStamp, v: 0 };
      stage.current.hold();
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={(e) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId || !stage.current) return;
      const dx = e.clientX - d.x, dt = Math.max(1, e.timeStamp - d.t);
      if (!dx) return;
      stage.current.turn(dx * RAD);
      d.v = 0.6 * d.v + 0.4 * (dx * RAD * 1000) / dt; d.x = e.clientX; d.t = e.timeStamp;
      if (!turned) setTurned(true);
    }}
    onPointerUp={(e) => { const d = drag.current; drag.current = null; if (d && e.timeStamp - d.t < 80) stage.current?.fling(d.v); }}
    onPointerCancel={() => { drag.current = null; }}>
    <img src={`${BASE}home/coco.webp`} width="1500" height="1000" alt="" draggable={false} fetchPriority="high" />
    <canvas ref={canvas} aria-hidden="true" />
    <div className="home-dims" ref={dims} aria-hidden="true" />
    <p className="home-turn" aria-hidden="true">Drag COCO to turn it</p>
  </div>;
}
