// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: Home's first scene. Its picture is there at once. When the page is quiet, the live world takes its place in the same frame, and then the
 * model starts, so the forklift drives on and COCO's laser runs. "Drive COCO" only has to fly the camera in behind it (game/stage.ts).
 * With data saving, on a slow line or without 3D the picture stays, and everything waits for the press.
 */
import { useEffect, useRef, useState } from 'react';
import { DEPOT, driveOff } from '../drive/start';
import { LaserScale } from '../drive/Hud';
import { Picture } from '../drive/Picture';
import type { Stage } from '../game/stage';
import { reducedMotion } from '../prefs';

interface Line { saveData?: boolean; effectiveType?: string; downlink?: number }
/** Somebody who saves data, or whose line would be busy for long: nothing large is fetched before it is asked for. */
const waits = () => { const c = (navigator as Navigator & { connection?: Line }).connection; return !!c && (!!c.saveData || /2g|3g/.test(c.effectiveType ?? '') || (c.downlink ?? 10) < 1.5); };
/** Once all that the page shows is there and nothing happens on it. */
function whenQuiet(go: () => void): () => void {
  let id = 0;
  const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200)), soon = () => { id = idle(go, { timeout: 1000 }) as number; };
  if (document.readyState === 'complete') soon(); else window.addEventListener('load', soon, { once: true });
  return () => { window.removeEventListener('load', soon); (window.cancelIdleCallback ?? window.clearTimeout)(id); };
}

export function FirstScene() {
  const box = useRef<HTMLDivElement>(null), [live, setLive] = useState(false);
  useEffect(() => {
    if (waits() || typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return;
    let gone = false, raf = 0, stage: Stage | null = null, done = () => {}, seen = true;
    const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); else rest(); }, { threshold: 0.05 });
    /** the world stands still while nobody sees it */
    const rest = () => { cancelAnimationFrame(raf); raf = 0; stage?.session?.pause(); };
    /** a device that needs this long for one picture (ms) has no graphics chip: it keeps the still one, and its strength for the model */
    let last = 0, cost = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? now - last : 0;
      if (last && dt < 15) return;   // sixty a second are enough to look at
      last = now;
      stage!.renderer.frame(Math.min(0.1, dt / 1000));
    };
    /** Before the model is there nothing moves, so nothing is drawn again. */
    const run = () => {
      if (!stage?.sceneReady || !stage.waiting || !stage.session?.world || !seen || document.hidden || raf) return;
      stage.session.start();
      last = 0;
      if (cost > 50 || reducedMotion()) { const s = stage.session; window.setTimeout(() => { if (stage!.waiting) { s.pause(); stage!.renderer.frame(0); } }, 400); } else raf = requestAnimationFrame(frame);
    };
    const onHide = () => (document.hidden ? rest() : run()), onSize = () => { if (stage?.sceneReady && stage.waiting) { stage.renderer.resize(); stage.renderer.frame(0); } };
    const quiet = whenQuiet(() => void (async () => {
      const [{ depotDrive, shot, stageFor }, { pickTier }, { chosenPlanner }] = await Promise.all([import('../game/stage'), import('../game/tier'), import('../game/planners')]);
      if (gone) return;
      const s = stage = stageFor(depotDrive(pickTier(), chosenPlanner(null)));
      (window as unknown as { __cocoStage?: Stage }).__cocoStage = s;   // for the checks
      done = s.claim(); s.wait();
      box.current!.append(s.canvas);
      s.renderer.cam.scene = shot('home'); s.renderer.cam.setMode('scene'); s.renderer.resize();
      await s.scene;
      if (gone || s.failed || !s.waiting) return;
      s.renderer.frame(0);
      setLive(true);
      cost = await s.renderer.costs();
      eye.observe(box.current!);
      document.addEventListener('visibilitychange', onHide); window.addEventListener('resize', onSize);
      void import('../game/GameApp');
      s.listen({ onWorld: run });
      void s.start();
    })().catch(() => { /* the picture stays */ }));
    return () => { gone = true; quiet(); eye.disconnect(); cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onHide); window.removeEventListener('resize', onSize); done(); };
  }, []);
  return <section className="home-top" aria-labelledby="home-title">
    <div className="home-scene" ref={box} data-live={live || undefined} data-testid="home-scene" role="img" aria-label="COCO, a four-wheeled robot with an orange arm, between two racks in a dark warehouse. Its laser sweeps the floor; a forklift crosses in front of it.">
      <Picture of="home" />
    </div>
    <div className="home-say">
      <h1 id="home-title">Drive a robot.<br />See what it sees.</h1>
      <p>COCO is a simulated warehouse robot. It runs in your browser, with nothing to install.</p>
      <a className="cl-go" href={DEPOT} data-testid="home-drive" onClick={driveOff(DEPOT, true)}>Drive COCO</a>
    </div>
    <LaserScale />
  </section>;
}
