// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: COCO coming apart into the links of its URDF, each with the name it has in the file. Turn it, or drag the slider.
 * The names stand down while COCO moves, and find their places again when it stops (names.ts).
 */
import { useEffect, useRef, useState } from 'react';
import type { CocoStage } from '../design/coco_stage';
import { reducedMotion } from '../prefs';
import { placeNames } from './names';
import { savesData, useSeen } from './useSeen';
import { useTurn } from './useTurn';

const BASE = import.meta.env.BASE_URL;
const NAMES = ['lidar_link', 'm_link3', 'm_link2', 'm_link1', 'grip1', 'chassis_link', 'wheel1', 'camera_link'];
/** the view, shared with the still (tools/v9/render_stills.mjs) */
export const APART = { yaw: -0.95, pitch: 0.3, dist: 1.5, lookY: 0.105, need: 1.44 };

export function TakeApart() {
  const [box, near] = useSeen<HTMLDivElement>('500px 0px');
  const [mid, inView] = useSeen<HTMLDivElement>('0px', 0.6);
  const canvas = useRef<HTMLCanvasElement>(null), names = useRef<HTMLDivElement>(null), lines = useRef<SVGSVGElement>(null);
  const stage = useRef<CocoStage | null>(null);
  const [ready, setReady] = useState(false);
  const [named, setNamed] = useState(false);
  const [apart, setApart] = useState(0);
  const touched = useRef(false);

  useEffect(() => {
    if (!near || savesData()) return;
    let gone = false, size: ResizeObserver | null = null, still = 0;
    void (async () => {
      try {
        const { CocoStage, POSES } = await import('../design/coco_stage');
        if (gone || !canvas.current) return;
        const s = new CocoStage(canvas.current, { ...APART, pose: POSES.home });
        stage.current = s;
        await s.load(`${BASE}assets3d/coco.glb`);
        if (gone) return;
        const name = () => {
          if (gone || s.apart < 0.35) return;
          const spans = [...names.current!.children] as HTMLElement[];
          const margin = -parseFloat(getComputedStyle(mid.current!).marginLeft) || 0;   // on a phone the picture fills the screen's width
          placeNames(s.seen(NAMES), spans.map((n) => [n.offsetWidth, n.offsetHeight] as const), margin).forEach((p, i) => {
            const line = lines.current!.children[i] as SVGLineElement;
            spans[i].style.visibility = line.style.visibility = p ? 'visible' : 'hidden';
            if (!p) return;
            spans[i].style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
            for (const [k, v] of Object.entries({ x1: p.from[0], y1: p.from[1], x2: p.to[0], y2: p.to[1] })) line.setAttribute(k, v.toFixed(1));
          });
          setNamed(true);
        };
        s.onFrame = () => { setNamed(false); window.clearTimeout(still); still = window.setTimeout(name, 140); };
        size = new ResizeObserver(() => s.resize());
        size.observe(canvas.current!);
        s.onLive = setReady;
        s.draw();
        setReady(true);
      } catch { stage.current?.dispose(); stage.current = null; }
    })();
    return () => { gone = true; window.clearTimeout(still); size?.disconnect(); stage.current?.dispose(); stage.current = null; };
  }, [near]);

  // it comes apart by itself once, when it is on screen
  useEffect(() => {
    if (!ready || !inView || touched.current) return;
    if (reducedMotion()) { stage.current?.jumpExplode(1); setApart(100); return; }
    stage.current?.setExplode(1); setApart(100);
  }, [ready, inView]);

  const turn = useTurn(stage);
  return <div className="home-apart" ref={box} data-testid="home-apart" data-ready={ready || undefined} data-named={named || undefined}>
    <div className="home-apart-view" ref={mid} {...turn} tabIndex={ready ? 0 : -1}
      aria-label="COCO taken apart: four wheels, the chassis, the arm in three links, two fingers, the camera and the laser scanner on its mast. Left and right arrow keys turn it.">
      <img src={`${BASE}home/apart.webp`} width="1440" height="1000" alt="" loading="lazy" draggable={false} />
      <canvas ref={canvas} aria-hidden="true" />
      <svg ref={lines} aria-hidden="true">{NAMES.map((n) => <line key={n} />)}</svg>
      <div className="home-names" ref={names} aria-hidden="true">{NAMES.map((n) => <span key={n}>{n}</span>)}</div>
    </div>
    {ready && <label className="home-apart-slide"><span>Pull it apart</span>
      <input type="range" min={0} max={100} value={apart} style={{ ['--done' as string]: `${apart}%` }}
        onChange={(e) => { touched.current = true; const v = Number(e.target.value); setApart(v); stage.current?.setExplode(v / 100); }} /></label>}
  </div>;
}
