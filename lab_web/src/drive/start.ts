// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: a tap on a world's picture, or on Start again, already means "drive", so the next drive begins by itself as soon
 * as it is ready. A shared link has had no tap, so it shows one Drive button (a browser needs a tap before full
 * screen and sound). Kept in memory only.
 */
let asked = false;
export const askToStart = () => { asked = true; };
export const startAsked = () => asked;
export const clearStart = () => { asked = false; };
