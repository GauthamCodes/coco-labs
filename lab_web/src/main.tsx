// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { Fragment, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { addressFor, entryRoute, publicPageFor, titleOf } from './publicPages';
import { needsRunIds, route } from './landing';
import { learnPage, learnTitle } from './lesson/pages';
import { askFor, withoutChip } from './game/files';
import { isKept } from './game/kept';
import { opensDrive } from './drive/start';
import { enterPhonePlay, leavePhonePlay } from './play/phone';
import { evidenceOf, screenOf, type Screen } from './design/screens';
import { css, NIGHT, PAPER } from './design/brush';
import { SkipLink } from './design/SkipLink';
import { applyMotion } from './design/motion';
import { SiteHeader } from './design/SiteHeader';
import { SiteFooter } from './design/SiteFooter';
import { GlobalSettings } from './shell/GlobalSettings';
import { navigate } from './ui/navigation';
import { decodeChallenge, urlFieldError } from './links/bounds.mjs';
import './design/design.css';
import './design/page.css';
import { loadedAgain } from './offline/gone';
import { watchInstall } from './offline/install';
import { initUpdates } from './offline/updates';
import { UpdateNotice } from './shell/UpdateNotice';
import { StageBoundary } from './ui/StageBoundary';
import { BadLink, NoModel, NotFound, PageError } from './pages/Errors';
applyMotion();
const root = createRoot(document.getElementById('root')!);
const BASE = import.meta.env.BASE_URL;
// a page that throws (no WebGL, a failed renderer) shows PageError, never a blank page
// the header is drawn here, outside the page, so it cannot move between pages (src/design/)
const PLACE = { home: null, worlds: 'drive', drive: 'drive', learn: 'learn', research: 'research', build: 'build', ros2: 'ros2', site: null } as const;
const render = (node: ReactNode, screen: Screen, footer = true) => {
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', screen === 'drive' || screen === 'home' ? NIGHT : css(PAPER.free));   // the browser's own bar on a phone, dark over the world
  root.render(<StrictMode>
    <SkipLink />
    {screen !== 'drive' && <SiteHeader over={screen === 'home'} here={PLACE[screen]} evidence={evidenceOf(screen, entryRoute(window.location))} note={screen === 'build' ? 'On this page nothing is simulated: the joints go where you set them.' : undefined} />}
    <Fragment key={window.location.pathname + window.location.search}><StageBoundary fallback={(error) => <><PageError error={error} /><SiteFooter /></>}>{node}{footer && <SiteFooter />}</StageBoundary></Fragment>
    <GlobalSettings />{screen !== 'drive' && <UpdateNotice />}
  </StrictMode>);
};
let generation = 0;
async function display(hops = 0) {
  const ownGeneration = ++generation;
  const params = entryRoute(window.location);
  const search = params.size ? '?' + params.toString() : '';
  if (!opensDrive(params)) void leavePhonePlay();   // V10: a phone is held as one likes again, whichever way this page was reached
  // GitHub Pages answers an address that leads nowhere with 404.html, which is this app (tools/build_public_pages.mjs)
  if (!publicPageFor(window.location.pathname)) { document.title = 'There is no page here · COCO Lab'; render(<NotFound />, 'site'); return; }
  let node: ReactNode;
  let footer = true;
  let screen: Screen = 'site';
  {
    let ids: Set<string> | null = null;
    if (needsRunIds(search)) {
      try { const response = await fetch(`${BASE}generated/v2/index.json`);
        const data = await response.json() as { runs?: { id: string }[] }; ids = new Set((data.runs ?? []).map(run => run.id));
      } catch { /* no index: route to the frozen archive rather than guess */ }
    }
    const destination = route(search, __LANDING__, ids);
    if (ownGeneration !== generation) return;
    if ('redirect' in destination) {
      const target = new URL(BASE + destination.redirect, window.location.href);
      if (target.pathname !== BASE) { window.location.replace(target.href); return; }
      window.history.replaceState(null, '', target);
      if (hops > 3) throw new Error('This address leads back to itself.');
      await display(hops + 1); return;
    }
    let linkError = urlFieldError(params);
    if (!linkError && (params.has('s') || params.has('z'))) {
      try { decodeChallenge(params); } catch (error) { linkError = String((error as Error).message); }
    }
    if (linkError) {
      document.title = 'We cannot open this link · COCO Lab';
      if (ownGeneration === generation) render(<BadLink why={linkError} />, 'site');
      return;
    }
    screen = screenOf(destination.app, params);
    // a page that has an address of its own shows it, whichever way somebody came: that is the one worth copying
    const own = addressFor(params), view = params.get('view'), kind = own ?? (view ? addressFor(new URLSearchParams({ view })) : null), page = kind ? publicPageFor(kind) : undefined;
    if (own && own !== window.location.pathname) window.history.replaceState(window.history.state, '', own + window.location.hash);
    const name = destination.app === 'learn' ? learnTitle(params) : destination.app === 'live' && params.get('robot') === 'external' ? 'Connect your own robot' : null;
    document.title = name ? `${name} · COCO Lab` : page ? titleOf(page) : 'COCO Lab';   // a page about one thing among many says which one itself
    switch (destination.app) {
      case 'title': { const { Home } = await import('./home/Home'); node = <Home />; break; }
      case 'privacy': { const { Privacy } = await import('./pages/Small'); node = <Privacy />; break; }
      case 'licences': { const { Licences } = await import('./pages/Small'); node = <Licences />; break; }
      case 'help': { const { Help } = await import('./pages/Help'); node = <Help />; break; }
      case 'directory': { const { AllPages } = await import('./pages/AllPages'); node = <AllPages />; break; }
      case 'about': { const { About } = await import('./pages/About'); node = <About />; break; }
      case 'compare': { const { CompareWorkspace } = await import('./compare/CompareWorkspace'); node = <CompareWorkspace />; break; }
      case 'workbench': { const { WorkbenchApp } = await import('./workbench/WorkbenchApp'); node = <WorkbenchApp />; break; }
      // R4: the bare Learn door opens the course (the seven tours stay at ?view=compare&tour=)
      case 'learn': node = await learnPage(params); break;
      case 'arena': { const { ArenaApp } = await import('./arena/ArenaApp'); node = <ArenaApp />; break; }
      case 'casefiles': { const { Recordings } = await import('./research/Recordings'); node = <Recordings />; break; }
      case 'play': {
        if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') { node = <NoModel />; screen = 'site'; break; }
        footer = screen === 'worlds';
        // V10: the world's files are asked for while the code that draws them loads; Python follows them (game/stage.ts)
        const world = params.get('world') === 'proving' ? 'proving' : params.get('game') === 'fetch_colour' ? 'depot_colours' : 'depot';
        if (params.get('game')) setTimeout(withoutChip, 0);
        if (params.get('game') && !isKept()) void askFor(world, world === 'depot' && params.get('game') === 'free' && !params.has('activity'));
        const { GameApp } = await import('./game/GameApp');
        node = <GameApp />;
        break;
      }
      case 'live': node = params.get('robot') === 'external' ? await import('./live/OwnRobot').then(({ OwnRobot }) => <OwnRobot />) : await import('./live/InsideRos2').then(({ InsideRos2 }) => <InsideRos2 />); break;
      case 'ros2': { const { RunRealRos2Page } = await import('./shell/RunRealRos2'); node = <RunRealRos2Page />; break; }
      case 'urdf': { const { UrdfStudio } = await import('./urdf/UrdfStudio'); node = <UrdfStudio />; break; }
    }
  }
  if (ownGeneration === generation) render(node, screen, footer);
}
const show = () => void display().catch(error => loadedAgain(error) || render(<PageError error={error instanceof Error ? error : new Error(String(error))} />, 'site'));
window.addEventListener('popstate', show);
document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  if (!(event.target instanceof Element)) return;
  const anchor = event.target.closest<HTMLAnchorElement>('a[href]');
  if (!anchor || anchor.target || anchor.hasAttribute('download')) return;
  const url = new URL(anchor.href);
  if (url.origin !== location.origin || !publicPageFor(url.pathname)) return;
  // a place on the page that is open already: the browser goes there by itself
  if (url.hash && url.pathname === location.pathname && url.search === location.search) return;
  event.preventDefault();
  if (opensDrive(entryRoute(url))) void enterPhonePlay();   // V10: on a phone this tap is the one that may take the whole screen and turn it
  if (url.hash && addressFor(entryRoute(url)) === location.pathname && !location.search) window.location.hash = url.hash;
  else navigate(url.pathname + url.search + url.hash);
});
initUpdates();
watchInstall();
show();
