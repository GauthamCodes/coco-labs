// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: a tap on a world's picture, or on Start again, already means "drive", so the next drive begins by itself as soon
 * as it is ready. A shared link has had no tap, so it shows one Drive button (a browser needs a tap before full
 * screen and sound). Kept in memory only.
 */
import type { MouseEvent } from 'react';
import { enterPhonePlay } from '../play/phone';
import { navigate } from '../ui/navigation';

let asked = false;
export const askToStart = () => { asked = true; };
export const startAsked = () => asked;
export const clearStart = () => { asked = false; };

/** The Depot, driving at once: what "Drive COCO" means. */
export const DEPOT = `${import.meta.env.BASE_URL}?view=play&game=free&world=depot`;
/** V10: the last press on Home: the drive it opens begins in Home's picture, and flies from there. */
let onHome = -Infinity;
export const fromHome = () => performance.now() - onHome < 4000;
/** For a link into a world, a challenge or a round: this tap is the one a phone needs for full screen, so no second one is asked for. */
export const driveOff = (href: string, home = false) => (e: MouseEvent) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  e.preventDefault();
  if (home) onHome = performance.now();
  askToStart();
  void enterPhonePlay({ landscape: false });
  navigate(href);
};
