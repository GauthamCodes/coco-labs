// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * The ONE place the site's deployment constants live.
 *
 * `DEFAULT_BASE` is the GitHub Pages project path (the repository's name).
 * `vite.config.ts` uses it unless the environment variable `LAB_BASE`
 * overrides it (e.g. `LAB_BASE=/ npm run build` for a root-served copy).
 * Application code never writes a path prefix: it uses Vite's
 * `import.meta.env.BASE_URL`, which is this value at build time.
 *
 * The Pyodide pin is here too, because both `index.html`'s CSP and the
 * worker must name exactly the same CDN directory (a test asserts it).
 */
export const DEFAULT_BASE = '/coco-labs/';
export const STAGING_BASE = '/coco-labs-staging/';

/**
 * What the BARE URL opens: the Arena (M1.10) or the v1 labs. A build-time
 * switch, so the landing page can be reverted in one commit (change this
 * line) or for one build (`LANDING=v1 npm run build`) if the phone results
 * are bad (owner's decision, 2026-10-09, docs/STATUS.md plan-change log).
 * Named views and v1 share links (`?view=`, `?bundle=`, `?v=`) are not
 * affected either way. `vite.config.ts` refuses any other value.
 */
export const DEFAULT_LANDING: 'arena' | 'v1' = 'arena';

/**
 * The camera a PHONE opens on (README rev 2, decision D1; M4.1). 3D is the
 * default experience; if Gautham's phone fails the M4 feasibility gate
 * (docs/v2/PHONE_GATE_M4.md), this becomes 'topdown' for phones and desktops
 * stay 3D. Changed only when his recorded results say so (docs/STATUS.md).
 */
export const PHONE_DEFAULT_CAMERA: '3d' | 'topdown' = '3d';

/**
 * Where the Live tab may open a coco.v1 WebSocket, and ask the same host's
 * /healthz before it does (the CSP's connect-src).
 * The local stack, plus the one remote endpoint below when it is set --
 * never by widening this to every `ws:`/`wss:`.
 */
export const LIVE_CONNECT_SRC_LOCAL: readonly string[] = [
  'ws://localhost:*', 'ws://127.0.0.1:*', 'http://localhost:*', 'http://127.0.0.1:*'];

/**
 * The scheduled REMOTE session's endpoint (Phase 2 Part C): the coco.v1
 * WebSocket. The public Live tab probes the same host's /healthz to say
 * "live now" truthfully -- only when that endpoint reports an open session,
 * never because it is set here. The owner's Tailscale Funnel
 * (docs/live/tunnel/README.md); offline between sessions. Setting it adds
 * exactly this host's wss: and https: origins to the CSP, nothing wider.
 */
// V7 (Gautham, 2026-12-15): not offered. It worked only while Gautham's laptop served it; the Live tab now
// redirects to "Run real ROS 2" (?view=ros2). The code stays: { ws: 'wss://coco-live.taile7cb60.ts.net/ws' }
// restores it.
export const LIVE_REMOTE: { ws: string } | null = null;

/**
 * V6.5: the hosted ROS 2 session broker (docs/v6/HOSTING.md). Gautham approved the host on 2026-12-13; it runs in
 * Malaysia West (Azure for Students allows only five regions, and only there had a 4-vCPU size free). It is not
 * always on: outside the hours it is started, the status page says offline and Play stays in the browser model.
 * The CSP gains exactly its https: and wss: origins.
 */
// V7 (Gautham, 2026-12-14): no paid hosting. V6.5's Azure host is parked, not deleted: put back
// { base: 'https://coco-ros2.malaysiawest.cloudapp.azure.com' } to offer it again (hosting/HOSTING.md).
const HOSTED_DEPLOYED: { base: string } | null = null;
/** Local tests only (hosting/measure/e2e_browser_local.py): VITE_COCO_HOSTED_BASE may point a build at a broker on this
 *  machine; any other host is refused, so the override can never widen what a deployed page connects to. */
export function localHostedOverride(v: string | undefined): { base: string } | null {
  if (!v) return null;
  const u = new URL(v);
  if (u.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(u.hostname)) throw new Error(`VITE_COCO_HOSTED_BASE must be a local http:// broker, got ${v}`);
  return { base: u.origin };
}
export const HOSTED_SESSIONS: { base: string } | null =
  HOSTED_DEPLOYED ?? localHostedOverride((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_COCO_HOSTED_BASE);
/** The broker's exact origins for the CSP (https: for the API, wss: for the proxied sockets); nothing wider. */
export function hostedConnectSrc(h: { base: string } | null): string[] {
  if (!h) return [];
  const u = new URL(h.base);
  if (u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname)) return [];   // LIVE_CONNECT_SRC_LOCAL covers it
  if (u.protocol !== 'https:') throw new Error(`HOSTED_SESSIONS must be https://, got ${h.base}`);
  return [`https://${u.host}`, `wss://${u.host}`];
}

/** The remote endpoint's two origins, for the CSP; none when unset. */
export function remoteConnectSrc(remote: { ws: string } | null): string[] {
  if (!remote) return [];
  const u = new URL(remote.ws);
  if (u.protocol !== 'wss:') throw new Error(`LIVE_REMOTE must be wss://, got ${remote.ws}`);
  return [`wss://${u.host}`, `https://${u.host}`];
}

/**
 * The CSP's WebSocket/probe origins: local, plus the remote endpoint's two.
 * A function, called only by vite.config.ts at build time, so none of it is
 * shipped in the page bundle.
 */
export function liveConnectSrc(): string[] {
  return [...LIVE_CONNECT_SRC_LOCAL, ...remoteConnectSrc(LIVE_REMOTE), ...hostedConnectSrc(HOSTED_DEPLOYED), ...codespacesConnectSrc(CODESPACES)];
}

/** Run the whole stack yourself: the Docker quickstart. */
export const DOCKER_QUICKSTART_URL = 'https://github.com/GauthamCodes/coco-labs/blob/main/docs/DOCKER.md';
/** Learn's evidence links (M2.8): a claim's committed file, on main. */
export const REPO_BLOB_URL = 'https://github.com/GauthamCodes/coco-labs/blob/main/';
/** V8.4: the guide's "How did it go?" link: GitHub's new-issue page with .github/ISSUE_TEMPLATE/first-visit.yml */
export const FIRST_VISIT_ISSUE_URL = 'https://github.com/GauthamCodes/coco-labs/issues/new?template=first-visit.yml';

/** Looked up 2026-09-30 (GitHub releases + npm); Python 3.14.2 inside. */
export const PYODIDE_VERSION = '314.0.7';
export const PYODIDE_INDEX_URL =
  `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

/** Empty disables counting entirely. A public, aggregate-only counter's HTTPS increment URL.
 * It contains only Gautham's counter ID, never a visitor ID or an authentication secret.
 * Contract and privacy requirements: docs/v2/COUNTER.md. */
export const VISIT_COUNTER_ID = '';
export function counterConnectSrc(): string[] {
  if (!VISIT_COUNTER_ID) return [];
  const endpoint = new URL(VISIT_COUNTER_ID);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.hash) throw new Error('Counter ID must be a public HTTPS increment URL');
  return [endpoint.origin];
}

/**
 * V7.2: "Run real ROS 2 in a free GitHub Codespace". The repository a visitor's Codespace is created from, and the
 * only domain whose forwarded ports this site opens WebSockets to (wss://*.app.github.dev in the CSP).
 */
export const CODESPACES = { repo: 'GauthamCodes/coco-labs', domain: 'app.github.dev' } as const;
export function codespacesConnectSrc(c: { domain: string } | null): string[] {
  if (!c) return [];
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(c.domain)) throw new Error(`CODESPACES.domain is not a host name: ${c.domain}`);
  return [`wss://*.${c.domain}`];
}
