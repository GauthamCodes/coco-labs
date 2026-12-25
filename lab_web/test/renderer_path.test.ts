// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/** The planned path's line takes every point of every new path (M2.4 fix). */

import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { describe, expect, it } from 'vitest';
import { setLinePoints } from '../src/arena/render/Renderer';

const pts = (n: number, y = 0) => Array.from({ length: n }, (_, i) => new THREE.Vector3(i, y, 0));
/** The pieces it is drawn in, each from a point to the next. */
const drawn = (l: Line2) => {
  const g = l.geometry, a = g.getAttribute('instanceStart'), b = g.getAttribute('instanceEnd');
  return a ? Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), b.getX(i), b.getY(i)]) : [];
};
const pieces = (p: THREE.Vector3[]) => p.slice(1).map((q, i) => [p[i].x, p[i].y, q.x, q.y]);

describe('setLinePoints', () => {
  it('draws a longer path whole, not cut to the first one', () => {
    const l = new Line2();
    setLinePoints(l, pts(3));
    setLinePoints(l, pts(7, 1));
    expect(drawn(l)).toEqual(pieces(pts(7, 1)));
  });

  it('draws a shorter path without the old tail', () => {
    const l = new Line2();
    setLinePoints(l, pts(7));
    setLinePoints(l, pts(2, 5));
    expect(drawn(l)).toEqual([[0, 5, 1, 5]]);
  });

  it('draws nothing for no path, and a path after it', () => {
    const l = new Line2();
    setLinePoints(l, pts(4));
    setLinePoints(l, []);
    expect(drawn(l)).toEqual([]);
    setLinePoints(l, pts(4));
    expect(drawn(l)).toHaveLength(3);
  });
});
