// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * How long a visitor's Codespace took in our own tests, in seconds from pressing Play to LIVE. With GitHub's ready-made
 * copy nearby (its prebuild): docs/v8/data/auto-open-main (211.8) and docs/v8/data/combined-codespace (233). Without
 * one, GitHub builds the container first: docs/v8/data/codespace-real/timings.json, create_to_ready_s.
 */
export const CODESPACE_TOOK = { ready_copy_s: [212, 233], built_s: 526 } as const;
