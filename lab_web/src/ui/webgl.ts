// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** What to try when the browser gives no WebGL. Plain text: a browser's own settings pages cannot be linked. */
export const WEBGL_ADVICE: readonly string[] = [
  'Load the page again. A browser turns 3D off for a while after its graphics driver had a problem.',
  'In Chrome, Edge or Brave, open Settings, then System. Turn on “Use graphics acceleration when available” and start the browser again.',
  'Close other tabs that show 3D. A browser keeps only a few of them going.',
  'Open chrome://gpu (in Brave, brave://gpu). Next to WebGL it should say “Hardware accelerated”.',
];
