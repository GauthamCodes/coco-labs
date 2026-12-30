// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * What a button over the world does, by a finger, a mouse, a key or an assistive click. A browser makes a click of the first finger on the screen only: with the left thumb on the stick, a second
 * one on View, Map or the main button did nothing. So a finger counts when it lifts on the button that it went down on, and the browser makes no click of it any more.
 */
import type { TouchEvent } from 'react';

export const press = (act: () => void) => ({
  onTouchEnd: (e: TouchEvent<HTMLElement>) => {
    const t = e.changedTouches[0], r = e.currentTarget.getBoundingClientRect();
    if (!t || t.clientX < r.left || t.clientX > r.right || t.clientY < r.top || t.clientY > r.bottom) return;   // slid off it
    if (e.cancelable) e.preventDefault();
    act();
  },
  onClick: act,
});
