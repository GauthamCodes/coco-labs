// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Research. `?view=workbench` is the list of questions and the index of tools, `&question=` one answer, `&tab=` one
 * tool. A link that carries an experiment (`exp=`, `#expz=`) opens it in the experiment builder and runs it again.
 */
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { AnswerPage } from './AnswerPage';
import { BenchmarksTab } from './Benchmarks';
import { DatasetsTab } from './Datasets';
import { Experiments } from './Experiments';
import { LeaderboardTab } from './Leaderboard';
import { ModelVsRos2Tab } from './ModelVsRos2';
import { QUESTIONS } from './questions';
import { ResearchHome } from './ResearchHome';
import { TABS, type Tab } from './tabs';
import { entryRoute } from '../publicPages';
import './pages.css';
import './tools.css';
import { useLive } from '../design/evidence';
import { Runs } from '../design/EvidenceLabel';

// R2.3: the Algorithm Studio (and CodeMirror with it) loads only when its page opens
const WorldEditor = lazy(() => import('../editor/WorldEditor').then((m) => ({ default: m.WorldEditor })));
const FleetApp = lazy(() => import('../fleet/FleetApp').then((m) => ({ default: m.FleetApp })));
const StudioTab = lazy(() => import('../studio/StudioTab'));
const BASE = import.meta.env.BASE_URL;

/** The tools with pages of their own: `&tab=` for one of them goes to that page (v8.0.1), with what else the address carries. */
const ELSEWHERE: readonly Tab[] = ['compare', 'recordings', 'inside'];
/** Which of Research's pages an address asks for. Exported for the tests. */
export function researchPage(q: URLSearchParams, hash = ''): { page: 'home' } | { page: 'answer'; id: string } | { page: 'tool'; tab: Tab } | { page: 'elsewhere'; href: string } {
  if (q.get('view') === 'fleet') return { page: 'tool', tab: 'fleet' };   // V3: its old links, and a fleet run's #xexp=..&xrun=
  const tool = TABS.find((t) => t.id === q.get('tab')), tab = tool?.id;
  if (tool && ELSEWHERE.includes(tool.id)) {
    const to = new URLSearchParams(tool.href.replace(/^\?/, ''));
    for (const [k, v] of q) if (k !== 'view' && k !== 'tab' && !to.has(k)) to.append(k, v);
    return { page: 'elsewhere', href: `?${to.toString()}${hash && hash !== '#' ? (hash.startsWith('#') ? hash : `#${hash}`) : ''}` };
  }
  if (tab) return { page: 'tool', tab };
  if (q.has('exp') || /(^#?|&)expz=/.test(hash)) return { page: 'tool', tab: 'experiments' };
  const id = q.get('question');
  return id && QUESTIONS.some((x) => x.id === id) ? { page: 'answer', id } : { page: 'home' };
}

const TOOL: Record<Tab, () => ReactNode> = {
  studio: () => <Suspense fallback={<p className="rs-note" role="status">Loading the editor…</p>}><StudioTab /></Suspense>,
  editor: () => <Suspense fallback={<p className="rs-note" role="status">Loading the floor…</p>}><WorldEditor /></Suspense>,
  fleet: () => <Suspense fallback={<p className="rs-note" role="status">Loading the fleet…</p>}><FleetApp /></Suspense>,
  benchmarks: () => <BenchmarksTab />, leaderboard: () => <LeaderboardTab />, gap: () => <ModelVsRos2Tab />, datasets: () => <DatasetsTab />,
  experiments: () => <Experiments />, recordings: () => null, compare: () => null, inside: () => null,   // these have pages of their own
};

export function WorkbenchApp() {
  const at = researchPage(entryRoute(window.location), window.location.hash);
  const tool = at.page === 'tool' ? TABS.find((t) => t.id === at.tab)! : null;
  useEffect(() => { if (tool) document.title = `${tool.label} · COCO Lab`; }, [tool]);   // the other pages have an address and a title of their own (public_pages.json)
  const away = at.page === 'elsewhere' ? BASE + at.href : null;
  useEffect(() => { if (away) window.location.replace(away); }, [away]);
  const drives = useLive();
  if (away) return <main className="rs" data-testid="workbench"><p className="rs-note" role="status"><a href={away}>Open the page</a></p></main>;
  if (at.page === 'home') return <ResearchHome />;
  if (at.page === 'answer') return <AnswerPage q={QUESTIONS.find((q) => q.id === at.id)!} />;
  if (at.page !== 'tool') return null;
  const up = tool!.up ?? { name: 'Research', href: '?view=workbench' };
  return <main className="rs" data-testid="workbench" data-tool={at.tab}>
    <header className="rs-top">
      <Runs evidence={drives} />
      <p className="rs-up"><a href={BASE + up.href}>{up.name}</a></p>
      <h1>{tool!.label}</h1>
      <p>{tool!.start ?? tool!.says}</p>
    </header>
    {TOOL[at.tab]()}
  </main>;
}
