// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { Fragment, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { entryRoute, publicPageFor } from './publicPages';
import { needsRunIds, route } from './landing';
import { warmModel } from './arena/worker_pool';
import { startLessonPreview } from './course/early';
import { AccessibleEntry } from './shell/AccessibleEntry';
import { AppFooter } from './shell/AppFooter';
import { evidenceOf, setDesign, v9Screen, type V9Screen } from './design/scope';
import { SiteHeader } from './design/SiteHeader';
import { SiteFooter } from './design/SiteFooter';
import { GlobalHelp } from './shell/help';
import { GlobalSettings } from './shell/GlobalSettings';
import { navigate } from './ui/navigation';
import { applyTheme, isTheme } from './ui/theme';
import { decodeChallenge, urlFieldError } from './links/bounds.mjs';
import './ui/style.css';
import './design/design.css';
import { registerStaticCache } from './offline/register';
import { initUpdates } from './offline/updates';
import { UpdateNotice } from './shell/UpdateNotice';
import { BrowserModelFallback, PageError, StageBoundary } from './ui/StageBoundary';
import '@fontsource-variable/outfit';
import '@fontsource-variable/manrope';
applyTheme();
const root = createRoot(document.getElementById('root')!);
const BASE = import.meta.env.BASE_URL;
// a page that throws (no WebGL, a failed renderer) shows PageError, never a blank page
// V9.1: the header is drawn here, outside the page, so it cannot move between pages (src/design/)
const PLACE = { home: null, worlds: 'drive', drive: 'drive', lesson: 'learn', research: 'research', build: 'build', ros2: 'ros2' } as const;
const render = (node: ReactNode, footer = true, v9: V9Screen | null = null) => {
  setDesign(v9 !== null);
  root.render(<StrictMode>
    <AccessibleEntry />
    {v9 && v9 !== 'drive' && <SiteHeader here={PLACE[v9]} evidence={evidenceOf(v9, new URLSearchParams(window.location.search))} research={v9 === 'research'} note={v9 === 'build' ? 'On this page nothing is simulated: the joints go where you set them.' : undefined} />}
    <Fragment key={window.location.pathname + window.location.search}><StageBoundary fallback={(error) => <PageError error={error} />}>{node}{footer && (v9 ? <SiteFooter /> : <AppFooter />)}</StageBoundary></Fragment>
    <GlobalSettings /><GlobalHelp />{v9 !== 'drive' && <UpdateNotice />}
  </StrictMode>);
};
let generation = 0;
async function display() {
  const ownGeneration = ++generation;
  const params = entryRoute(window.location);
  const search = params.size ? '?' + params.toString() : '';
  const requestedTheme = params.get('theme');
  if (isTheme(requestedTheme)) applyTheme(requestedTheme);
  const reference = params.get('reference');
  let node: ReactNode;
  let footer = true;
  let v9: V9Screen | null = null;
  if (['title', 'play', 'compare'].includes(reference ?? '') && !['run', 'replay', 'casefile', 'play', 'c', 'l', 's', 'z'].some(key => params.has(key))) {
    footer = false;
    const { ReferenceScreens } = await import('./ui/reference/ReferenceScreens'); node = <ReferenceScreens />;
  } else {
    let ids: Set<string> | null = null;
    if (needsRunIds(search)) {
      try { const response = await fetch(`${BASE}generated/v2/index.json`, { credentials: 'omit' });
        const data = await response.json() as { runs?: { id: string }[] }; ids = new Set((data.runs ?? []).map(run => run.id));
      } catch { /* no index: route to the frozen archive rather than guess */ }
    }
    const destination = route(search, __LANDING__, ids);
    if (ownGeneration !== generation) return;
    if ('redirect' in destination) {
      const target = new URL(BASE + destination.redirect, window.location.href);
      if (target.pathname !== BASE) { window.location.replace(target.href); return; }
      window.history.replaceState(null, '', target); await display(); return;
    }
    let linkError = urlFieldError(params);
    if (!linkError && (params.has('s') || params.has('z'))) {
      try { decodeChallenge(params); } catch (error) { linkError = String((error as Error).message); }
    }
    if (linkError) {
      if (ownGeneration === generation) render(<main><p role="alert">Share link refused: {linkError}</p></main>);
      return;
    }
    v9 = v9Screen(destination.app, params);
    const titles = { title: '', directory: 'All tools', concepts: 'Explore robotics concepts', help: 'Help and glossary', privacy: 'Privacy', licences: 'Licences and credits', about: 'About', compare: 'Compare',
      workbench: 'Workbench', learnhome: 'Learn', arena: 'Inspect the robot', learn: 'Learn',
      casefiles: 'Recordings', play: 'Play', live: 'Live Stack', status: 'Real ROS 2 sessions: status', ros2: 'Run real ROS 2', urdf: 'URDF Studio', algorithms: 'How algorithms move the robot' };
    const currentPage = publicPageFor(location.pathname);
    const staticTitle = currentPage?.view === params.get('view') && (!currentPage?.topic || currentPage.topic === params.get('topic'))
      ? currentPage.title
      : undefined;
    const area = v9 === 'lesson' ? 'A* against Dijkstra' : staticTitle ?? titles[destination.app];
    document.title = area ? area + ' · COCO Lab' : 'COCO Lab';
    switch (destination.app) {
      case 'title': { const { Home } = await import('./home/Home'); node = <Home />; break; }
      case 'privacy': { const { PrivacyPage } = await import('./shell/TrustPages'); node = <PrivacyPage />; break; }
      case 'licences': { const { LicencesPage } = await import('./shell/TrustPages'); node = <LicencesPage />; break; }
      case 'help': { const { HelpPage } = await import('./shell/HelpPage'); node = <HelpPage />; break; }
      case 'concepts': { const { ConceptsApp } = await import('./concepts/ConceptsApp'); node = <ConceptsApp />; break; }
      case 'directory': { const { Directory } = await import('./shell/Directory'); node = <Directory />; break; }
      case 'about': { const { AboutPage } = await import('./shell/AboutPage'); node = <AboutPage />; break; }
      case 'compare': { const { CompareWorkspace } = await import('./compare/CompareWorkspace'); node = <CompareWorkspace />; break; }
      case 'workbench': { const { WorkbenchApp } = await import('./workbench/WorkbenchApp'); node = <WorkbenchApp />; break; }
      // R4: the bare Learn door opens the course (the seven tours stay at ?view=compare&tour=)
      case 'learnhome': {
        if (v9 === 'lesson') { const { AstarLesson } = await import('./lesson/AstarLesson'); node = <AstarLesson />; break; }
        startLessonPreview(window.location.search);
        const { CourseApp } = await import('./course/CourseApp');
        node = <CourseApp />;
        break;
      }
      case 'arena': { const { ArenaApp } = await import('./arena/ArenaApp'); node = <ArenaApp />; break; }
      case 'learn': { startLessonPreview(window.location.search); const { LearnApp } = await import('./learn/LearnApp'); node = <LearnApp />; break; }
      case 'casefiles': { const { CaseFilesApp } = await import('./casefiles/CaseFilesApp'); node = <CaseFilesApp />; break; }
      case 'play': {
        if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') { node = <BrowserModelFallback />; break; }
        footer = v9 === 'worlds';
        // G1: the game shell owns ?view=play; every M5 challenge link (c, l, s, z, list) keeps M5's Play
        if (['c', 'l', 's', 'z', 'list'].some((key) => params.has(key))) { const { PlayApp } = await import('./play/PlayApp'); node = <PlayApp />; }
        else {
          // Start the interpreter while this game's drawing code loads.
          const warmed = params.get('game') && typeof Worker !== 'undefined' ? warmModel() : undefined;
          const [{ GameApp }] = await Promise.all([import('./game/GameApp'), warmed]);
          node = <GameApp />;
        }
        break;
      }
      case 'live': { const { LiveApp } = await import('./ui/LiveApp'); node = <LiveApp />; break; }
      case 'ros2': { const { RunRealRos2Page } = await import('./shell/RunRealRos2'); node = <RunRealRos2Page />; break; }
      case 'status': { const { HostedStatusPage } = await import('./shell/HostedStatus'); node = <HostedStatusPage />; break; }
      case 'algorithms': { const { AlgorithmsPath } = await import('./learn/AlgorithmsPath'); node = <AlgorithmsPath />; break; }
      case 'urdf': { const { UrdfStudio } = await import('./urdf/UrdfStudio'); node = <UrdfStudio />; break; }
    }
  }
  if (ownGeneration === generation) render(node, footer, v9);
}
const show = () => void display().catch(error => render(<PageError error={error instanceof Error ? error : new Error(String(error))} />));
window.addEventListener('popstate', show);
document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  if (!(event.target instanceof Element)) return;
  const anchor = event.target.closest<HTMLAnchorElement>('a[href]');
  if (!anchor || anchor.target || anchor.hasAttribute('download')) return;
  const url = new URL(anchor.href);
  if (url.origin !== location.origin || url.pathname !== BASE || (url.hash && url.search === location.search)) return;
  event.preventDefault(); navigate(url.pathname + url.search + url.hash);
});
initUpdates();
registerStaticCache();
show();
