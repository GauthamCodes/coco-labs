// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: COCO on the first screen, from its own 3D file, to turn by hand. A still picture of the same view is painted
 * first, so nothing waits for 3D; it stays when the browser has no 3D or the visitor saves data.
 */
import { useEffect, useRef, useState } from 'react';
import type { CocoStage } from '../design/coco_stage';
import { savesData } from './useSeen';
import { useTurn } from './useTurn';

const BASE = import.meta.env.BASE_URL;
/** The view, shared with the still (tools/v9/render_stills.mjs draws it with these numbers). */
export const HERO = { yaw: 0.62, pitch: 0.3, dist: 1.34, lookY: 0.112, wide: { shift: [0.17, 0] as const, need: 1.76 }, tight: { shift: [0.17, 0] as const, need: 1.9 }, narrow: { shift: [0.045, -0.05] as const, need: 1.26 } };
/** COCO above the words instead of beside them, and a little smaller where the words need the room; home.css has the same two conditions. */
const UPRIGHT = '(max-width: 559px), (max-width: 699px) and (min-height: 481px), (max-width: 960px) and (max-aspect-ratio: 7/5)', TIGHT = '(max-width: 1239px)';

export function Coco() {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), dims = useRef<HTMLDivElement>(null);
  const stage = useRef<CocoStage | null>(null);
  const [live, setLive] = useState(false);
  const [turned, setTurned] = useState(false);

  useEffect(() => {
    if (savesData()) return;
    let gone = false, size: ResizeObserver | null = null;
    const upright = matchMedia(UPRIGHT), tight = matchMedia(TIGHT), view = () => (upright.matches ? HERO.narrow : tight.matches ? HERO.tight : HERO.wide);
    const place = () => stage.current?.frame(view());
    const start = async () => {
      try {
        const { CocoStage, POSES } = await import('../design/coco_stage');
        if (gone || !canvas.current) return;
        const { yaw, pitch, dist, lookY } = HERO;
        const s = new CocoStage(canvas.current, { yaw, pitch, dist, lookY, pose: POSES.lift, dims: dims.current, ...view() });
        stage.current = s;
        await s.load(`${BASE}assets3d/coco.glb`);
        if (gone) return;
        size = new ResizeObserver(place);
        size.observe(host.current!);
        upright.addEventListener('change', place);
        s.onLive = setLive;
        setLive(true);
      } catch { stage.current?.dispose(); stage.current = null; }   // the still stays
    };
    // after the page has painted and settled
    const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200));
    const id = idle(() => void start(), { timeout: 1500 });
    return () => {
      gone = true; size?.disconnect(); upright.removeEventListener('change', place);
      (window.cancelIdleCallback ?? window.clearTimeout)(id as number);
      stage.current?.dispose(); stage.current = null;
    };
  }, []);

  const turn = useTurn(stage, () => { if (!turned) setTurned(true); });
  return <div className="home-coco" ref={host} data-live={live || undefined} data-turned={turned || undefined} data-testid="home-coco" {...turn} tabIndex={live ? 0 : -1}
    aria-label="COCO, a four-wheeled robot with an orange arm, a gripper and a laser scanner on a mast. Left and right arrow keys turn it.">
    <img src={`${BASE}home/coco.webp`} width="1500" height="1000" alt="" draggable={false} fetchPriority="high" />
    <canvas ref={canvas} aria-hidden="true" />
    <div className="home-dims" ref={dims} aria-hidden="true" />
    <p className="home-turn" aria-hidden="true">Drag COCO to turn it</p>
  </div>;
}
