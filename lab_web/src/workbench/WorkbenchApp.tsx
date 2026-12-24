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
import './pages.css';
import './tools.css';

// R2.3: the Algorithm Studio (and CodeMirror with it) loads only when its page opens
const WorldEditor = lazy(() => import('../editor/WorldEditor').then((m) => ({ default: m.WorldEditor })));
const FleetApp = lazy(() => import('../fleet/FleetApp').then((m) => ({ default: m.FleetApp })));
const StudioTab = lazy(() => import('../studio/StudioTab'));
const BASE = import.meta.env.BASE_URL;

/** What each tool is called at the top of its own page. */
const TITLES: Partial<Record<Tab, string>> = { studio: 'Test your own algorithm', experiments: 'Set up an experiment', editor: 'Draw your own world', fleet: 'Several robots at once', gap: 'The browser model against ROS 2' };

/** Which of Research's pages an address asks for. Exported for the tests. */
export function researchPage(q: URLSearchParams, hash = ''): { page: 'home' } | { page: 'answer'; id: string } | { page: 'tool'; tab: Tab } {
  if (q.get('view') === 'fleet') return { page: 'tool', tab: 'fleet' };   // V3: its old links, and a fleet run's #xexp=..&xrun=
  const tab = TABS.find((t) => t.id === q.get('tab'))?.id;
  if (tab) return { page: 'tool', tab };
  if (q.has('exp') || /(^#?|&)expz=/.test(hash)) return { page: 'tool', tab: 'experiments' };
  const id = q.get('question');
  return id && QUESTIONS.some((x) => x.id === id) ? { page: 'answer', id } : { page: 'home' };
}

const TOOL: Record<Tab, () => ReactNode> = {
  studio: () => <Suspense fallback={<p className="rs-note" role="status">Loading the Algorithm Studio…</p>}><StudioTab /></Suspense>,
  editor: () => <Suspense fallback={<p className="rs-note" role="status">Loading the world editor…</p>}><WorldEditor /></Suspense>,
  fleet: () => <Suspense fallback={<p className="rs-note" role="status">Loading the fleet…</p>}><FleetApp embedded /></Suspense>,
  benchmarks: () => <BenchmarksTab />, leaderboard: () => <LeaderboardTab />, gap: () => <ModelVsRos2Tab />, datasets: () => <DatasetsTab />,
  experiments: () => <Experiments />, recordings: () => null, compare: () => null,
};

export function WorkbenchApp() {
  const at = researchPage(new URLSearchParams(window.location.search), window.location.hash);
  const tool = at.page === 'tool' ? TABS.find((t) => t.id === at.tab)! : null;
  const title = tool ? tool.label : 'Research';
  useEffect(() => { if (at.page !== 'answer') document.title = `${title} · COCO Lab`; }, [at.page, title]);
  if (at.page === 'home') return <ResearchHome />;
  if (at.page === 'answer') return <AnswerPage q={QUESTIONS.find((q) => q.id === at.id)!} />;
  return <main className="rs" data-testid="workbench" data-tool={at.tab}>
    <header className="rs-top">
      <p className="rs-up"><a href={`${BASE}?view=workbench#tools`}>Research</a></p>
      <h1>{TITLES[at.tab] ?? tool!.label}</h1>
      <p>{tool!.says}</p>
    </header>
    {TOOL[at.tab]()}
  </main>;
}
