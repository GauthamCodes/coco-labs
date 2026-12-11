// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V5.5: a Learn link's prediction file used to start only after the Learn code arrived and
 * mounted, so a cold CDN edge for either file doubled the wait (desktop Learn first goal,
 * median of 6: 1.083 s against V4's 0.518 s on the same CDN). The route starts the file at
 * once, and CourseApp takes the response that is already on its way.
 *
 * Only the prediction preview starts early. The full course still follows it, as V5.1 chose.
 */
const BASE = import.meta.env.BASE_URL;
let early: { path: string; response: Promise<Response> } | null = null;

/** The file CourseApp will ask for first, for this address, or null when it shows no preview. */
export function previewPath(search: string): string | null {
  const q = new URLSearchParams(search);
  const lesson = q.get('lesson');
  const step = q.get('step');
  if (!lesson || q.get('page') || (step !== null && step !== 'predict') || !/^[a-z0-9-]+$/.test(lesson)) return null;
  return `course/predict/${lesson}.json`;
}

export function startLessonPreview(search: string): void {
  const path = previewPath(search);
  if (!path || early?.path === path) return;
  early = { path, response: fetch(`${BASE}generated/${path}`, { credentials: 'omit' }) };
}

/** The early response for this file, at most once. */
export function takeEarly(path: string): Promise<Response> | null {
  if (early?.path !== path) return null;
  const { response } = early;
  early = null;
  return response;
}
