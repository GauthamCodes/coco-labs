// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V7.2: "Run real ROS 2 in a free GitHub Codespace". The visitor's own Codespace runs COCO's stack
 * (.devcontainer) and forwards ports 8765 (read-only topics) and 8766 (the code-protected coco.v1 gateway)
 * as https://<codespace>-<port>.app.github.dev. Its terminal prints a link back here:
 *   ?view=play&game=free&world=depot&live=codespace&cs=<name>&csd=app.github.dev#code=<code>
 * The code rides in the #fragment, which a browser never sends to any server; this page reads it once, removes
 * it from the address bar and keeps it only in memory. Only the app.github.dev domain is accepted (it is the
 * one the CSP allows), and the name must look like a Codespace's.
 */
import { CODESPACES } from '../../site.config';

export interface CodespaceTarget { name: string; domain: string }
export interface CodespaceLink extends CodespaceTarget { code: string }

const NAME = /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/;
const CODE = /^[0-9A-Z]{8}$/;

/** The page that creates a Codespace from this repository (GitHub's own "Open in Codespaces" link). */
export const codespaceNewUrl = () => `https://codespaces.new/${CODESPACES.repo}?quickstart=1`;

/** The bridge (topics) and gateway (control) sockets of a Codespace's forwarded ports. */
export function codespaceUrls(t: CodespaceTarget): { bridge: string; gateway: string } {
  return { bridge: `wss://${t.name}-8765.${t.domain}`, gateway: `wss://${t.name}-8766.${t.domain}/ws` };
}

/** Read ?live=codespace&cs=&csd= and #code= ; null unless every part is valid. */
export function parseCodespaceLink(search: string, hash: string): CodespaceLink | null {
  const q = new URLSearchParams(search);
  if (q.get('live') !== 'codespace') return null;
  const name = q.get('cs') ?? '';
  const domain = q.get('csd') ?? CODESPACES.domain;
  const code = new URLSearchParams(hash.replace(/^#/, '')).get('code') ?? '';
  if (!NAME.test(name) || domain !== CODESPACES.domain) return null;
  return { name, domain, code: CODE.test(code) ? code : '' };
}

/**
 * What a visitor pastes, as a Codespace: its name, a forwarded-port URL (https://NAME-8766.app.github.dev/...),
 * or the whole link the terminal printed. Null if it is none of these.
 */
export function parseCodespaceInput(text: string): CodespaceLink | null {
  const t = text.trim();
  if (!t) return null;
  if (NAME.test(t)) return { name: t, domain: CODESPACES.domain, code: '' };
  let u: URL;
  try { u = new URL(t); } catch { return null; }
  const link = parseCodespaceLink(u.search, u.hash);
  if (link) return link;
  const m = u.hostname.match(/^(.+)-(\d{2,5})\.(.+)$/);
  if (!m || m[3] !== CODESPACES.domain || !NAME.test(m[1])) return null;
  return { name: m[1], domain: m[3], code: '' };
}

/** Remove the code (and the codespace parameters) from the address bar, so it is not bookmarked or shared. */
export function forgetLinkInAddressBar(): void {
  try {
    const u = new URL(window.location.href);
    for (const k of ['live', 'cs', 'csd']) u.searchParams.delete(k);
    u.hash = '';
    window.history.replaceState(null, '', u.toString());
  } catch { /* the address stays as it was */ }
}

/** V8.3: a Codespace handed over from another tab must pass the same checks as one read from the address bar. */
export function isCodespaceTarget(l: { name: string; domain: string; code: string }): boolean {
  return NAME.test(l.name) && l.domain === CODESPACES.domain && (l.code === '' || CODE.test(l.code));
}

/** V8.3: Play, waiting for a Codespace this visitor just asked GitHub for (the model plays meanwhile). */
export const CODESPACE_WAIT_SEARCH = '?view=play&game=free&world=depot&live=codespace-wait';

/** V8.4: "How did it go?": GitHub's new-issue page with the first-visit form (.github/ISSUE_TEMPLATE/first-visit.yml) */
export const firstVisitIssueUrl = () => 'https://github.com/GauthamCodes/coco-labs/issues/new?template=first-visit.yml';
