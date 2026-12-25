// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * How a drive starts: a tap on "Drive COCO", on a world, a challenge or Start again means "drive", so the drive begins by itself as soon as it is ready. On a
 * phone the same tap takes the whole screen and turns it sideways (V10, play/phone.ts): a browser allows neither without one.
 */
import type { MouseEvent } from 'react';
import { enterPhonePlay } from '../play/phone';
import { navigate } from '../ui/navigation';

/** Call it in the tap itself. */
export const askToStart = () => { void enterPhonePlay(); };
/** Whether an address (its words, publicPages.ts) opens a drive or a challenge, and not the page where one chooses. */
export const opensDrive = (words: URLSearchParams) => words.get('view') === 'play' && words.has('game');

/** The Depot, driving at once: what "Drive COCO" means. */
export const DEPOT = `${import.meta.env.BASE_URL}?view=play&game=free&world=depot`;
/** V10: the last press on Home: the drive it opens begins in Home's picture, and flies from there. */
let onHome = -Infinity;
export const fromHome = () => performance.now() - onHome < 4000;
/** For a link into a drive that has something of its own to say. (Every other one is seen to by main.tsx.) */
export const driveOff = (href: string, home = false) => (e: MouseEvent) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  e.preventDefault();
  if (home) onHome = performance.now();
  askToStart();
  navigate(href);
};
