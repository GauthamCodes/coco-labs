// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the browser tools know the page by its words in one place only; they are the page's own. */
import { expect, it } from 'vitest';
import { STAGE_WORDS } from '../src/live/codespace_wait';
// @ts-expect-error a plain .mjs tool without types
import { STAGES } from '../tools/v9/live_page.mjs';

it('names each stage of a starting Codespace as the page does', () => {
  expect(STAGES).toEqual(Object.fromEntries(Object.entries(STAGE_WORDS).map(([stage, words]) => [words, stage])));
});
