// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/// <reference types="vite/client" />

/** The commit the site was built from (`GITHUB_SHA`), or "local". */
declare const __BUILD_COMMIT__: string;
/** The pinned Pyodide version, from site.config.ts. */
declare const __PYODIDE_VERSION__: string;
/** What the bare URL opens: `LANDING`, else site.config.ts `DEFAULT_LANDING`. */
declare const __LANDING__: 'arena' | 'v1';

declare const __LAB_VERSION__: string;
