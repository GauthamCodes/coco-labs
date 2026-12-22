// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: COCO coming apart into the links of its URDF, each with the name it has in the file. Turn it, or drag the slider. */
import { useEffect, useRef, useState } from 'react';
import type { CocoStage } from '../design/coco_stage';
import { reducedMotion } from '../prefs';
import { savesData, useSeen } from './useSeen';

const BASE = import.meta.env.BASE_URL;
/** link name, and which way its label stands from the part (pixels) */
const NAMES: [string, number, number][] = [
  ['lidar_link', -58, -8], ['m_link2', 10, -62], ['m_link3', 44, -40], ['grip1', 34, 34], ['m_link1', -72, 2], ['camera_link', 40, 40], ['wheel1', -46, 62], ['chassis_link', -96, -34],
];
/** the view, shared with the still (tools/v9/render_stills.mjs) */
export const APART = { yaw: -0.95, pitch: 0.3, dist: 1.92, lookY: 0.165 };

export function TakeApart() {
  const [box, near] = useSeen<HTMLDivElement>('500px 0px');
  const [mid, inView] = useSeen<HTMLDivElement>('0px', 0.6);
  const canvas = useRef<HTMLCanvasElement>(null), names = useRef<HTMLDivElement>(null), lines = useRef<SVGSVGElement>(null);
  const stage = useRef<CocoStage | null>(null);
  const [ready, setReady] = useState(false);
  const [apart, setApart] = useState(0);
  const touched = useRef(false);

  useEffect(() => {
    if (!near || savesData()) return;
    let gone = false, size: ResizeObserver | null = null;
    void (async () => {
      try {
        const { CocoStage, POSES } = await import('../design/coco_stage');
        if (gone || !canvas.current) return;
        const s = new CocoStage(canvas.current, { ...APART, need: 1.05, pose: POSES.home });
        stage.current = s;
        await s.load(`${BASE}assets3d/robot_high.glb`);
        if (gone) return;
        s.onFrame = () => {
          const on = s.apart > 0.35;
          names.current!.style.opacity = lines.current!.style.opacity = on ? '1' : '0';
          NAMES.forEach(([link, dx, dy], i) => {
            const p = s.partAt(link), text = names.current!.children[i] as HTMLElement, line = lines.current!.children[i];
            if (!p) return;
            const k = Math.min(1, canvas.current!.clientWidth / 640), x = p[0] + dx * k, y = p[1] + dy * k;
            text.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${dx < -20 ? '-100%' : dx > 20 ? '0' : '-50%'}, ${dy < 0 ? '-100%' : '0'})`;
            line.setAttribute('x1', p[0].toFixed(1)); line.setAttribute('y1', p[1].toFixed(1)); line.setAttribute('x2', x.toFixed(1)); line.setAttribute('y2', y.toFixed(1));
          });
        };
        size = new ResizeObserver(() => s.resize());
        size.observe(canvas.current!);
        s.draw();
        setReady(true);
      } catch { stage.current?.dispose(); stage.current = null; }
    })();
    return () => { gone = true; size?.disconnect(); stage.current?.dispose(); stage.current = null; };
  }, [near]);

  // it comes apart by itself once, when it is on screen
  useEffect(() => {
    if (!ready || !inView || touched.current) return;
    if (reducedMotion()) { stage.current?.jumpExplode(1); setApart(100); return; }
    stage.current?.setExplode(1); setApart(100);
  }, [ready, inView]);

  const drag = useRef<{ id: number; x: number } | null>(null);
  return <div className="home-apart" ref={box} data-testid="home-apart" data-ready={ready || undefined}>
    <div className="home-apart-view" ref={mid}
      onPointerDown={(e) => { drag.current = { id: e.pointerId, x: e.clientX }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { const d = drag.current; if (d?.id === e.pointerId) { stage.current?.turn((e.clientX - d.x) * 0.0085); d.x = e.clientX; } }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      <img src={`${BASE}home/apart.webp`} width="1300" height="1000" alt="COCO taken apart: four wheels, the chassis, the arm in three links, two fingers, the camera and the laser scanner on its mast" loading="lazy" draggable={false} />
      <canvas ref={canvas} aria-hidden="true" />
      <svg ref={lines} aria-hidden="true">{NAMES.map(([n]) => <line key={n} />)}</svg>
      <div className="home-names" ref={names} aria-hidden="true">{NAMES.map(([n]) => <span key={n}>{n}</span>)}</div>
    </div>
    {ready && <label className="home-apart-slide"><span>Pull it apart</span>
      <input type="range" min={0} max={100} value={apart} style={{ ['--done' as string]: `${apart}%` }}
        onChange={(e) => { touched.current = true; const v = Number(e.target.value); setApart(v); stage.current?.setExplode(v / 100); }} /></label>}
  </div>;
}
