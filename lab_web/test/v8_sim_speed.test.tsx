// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V8 close: LIVE says how fast the simulation itself runs, from Gazebo's /clock against real time. */
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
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
  it('appears in the LIVE strip only, never on the model', () => {
    expect(renderToStaticMarkup(<TelemetryStrip s={null} live rtf={0.51} />)).toContain('Simulation running at 0.5× real time');
    expect(renderToStaticMarkup(<TelemetryStrip s={null} live rtf={null} />)).not.toContain('Simulation running');
    expect(renderToStaticMarkup(<TelemetryStrip s={null} rtf={0.51} />)).not.toContain('Simulation running');
    expect(readFileSync(new URL('../src/game/PlayGame.tsx', import.meta.url), 'utf8')).toContain('rtf={liveOn ? clock.current.rtf() : null}');
  });
});
