// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V8 close: LIVE says how fast the simulation itself runs, from Gazebo's /clock against real time. */
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Speed } from '../src/drive/Hud';
import { TelemetryStrip } from '../src/game/hud/RosHud';
import { SimClock, simSpeedText } from '../src/ros/telemetry';

describe('V8 close: simulation speed in LIVE', () => {
  it('says the measured speed with one decimal, and nothing before a measurement', () => {
    expect(simSpeedText(0.5)).toBe('Simulation running at 0.5× real time');
    expect(simSpeedText(0.53)).toBe('Simulation running at 0.5× real time');
    expect(simSpeedText(0.99)).toBe('Simulation running at 1.0× real time');
    for (const x of [null, undefined, 0, -1, Number.NaN, Number.POSITIVE_INFINITY]) expect(simSpeedText(x)).toBe('');
  });
  it('measures it from sim time against real time (a half-speed Gazebo reads 0.5×)', () => {
    const c = new SimClock();
    c.resume(0);
    for (let ms = 0; ms <= 2000; ms += 100) c.tick(ms / 2000, ms / 100, ms);
    expect(simSpeedText(c.rtf())).toBe('Simulation running at 0.5× real time');
  });
  it('V9: never measures across two clocks: connecting to Gazebo, or starting again, begins a new measurement', () => {
    const c = new SimClock();
    c.resume(0);
    for (let ms = 0; ms <= 1000; ms += 100) c.tick(ms / 1000, ms / 100, ms);
    c.tick(431.7, 1, 1100, 'live');                                   // Gazebo's own clock is far ahead of the model's
    expect(c.rtf()).toBeNull();
    for (let ms = 1200; ms <= 1600; ms += 100) c.tick(431.7 + (ms - 1100) / 2000, 1, ms, 'live');
    expect(simSpeedText(c.rtf())).toBe('Simulation running at 0.5× real time');
    c.tick(1.1, 12, 1700);                                            // disconnected: the model's clock again
    expect(c.rtf()).toBeNull();
    for (let ms = 1800; ms <= 2200; ms += 100) c.tick(1.1 + (ms - 1700) / 1000, 12, ms);
    c.tick(0.05, 1, 2300);                                            // the run starts again at zero
    expect(c.rtf()).toBeNull();
  });
  it('V9: Gazebo goes on while Pause is open, and the speed is still right when it closes', () => {
    const c = new SimClock(), speeds: string[] = [];
    let ms = 0;
    const ticks = (until: number) => { for (; ms <= until; ms += 100) { c.tick(431.7 + ms / 2000, 1, ms, 'live'); speeds.push(simSpeedText(c.rtf())); } };
    c.resume(0); ticks(3000);
    c.pause(3000); ticks(33000);
    c.resume(33000); ticks(36000);
    expect(new Set(speeds)).toEqual(new Set(['', 'Simulation running at 0.5× real time']));
  });
  it('appears in the LIVE strip only, never on the model', () => {
    expect(renderToStaticMarkup(<TelemetryStrip s={null} live rtf={0.51} />)).toContain('Simulation running at 0.5× real time');
    expect(renderToStaticMarkup(<TelemetryStrip s={null} live rtf={null} />)).not.toContain('Simulation running');
    expect(renderToStaticMarkup(<TelemetryStrip s={null} rtf={0.51} />)).not.toContain('Simulation running');
    expect(readFileSync(new URL('../src/game/PlayGame.tsx', import.meta.url), 'utf8')).toContain("live={liveOn ? simSpeedText(clock.current.rtf()) : ''}");
    expect(renderToStaticMarkup(<Speed v={0} live={simSpeedText(0.51)} />)).toContain('Simulation running at 0.5× real time');
    expect(renderToStaticMarkup(<Speed v={0} live="" />)).not.toContain('Simulation running');
  });
});
