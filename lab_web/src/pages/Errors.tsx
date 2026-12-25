// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: when a page cannot be shown: what happened, what to try, and where to go instead. Never an empty page. */
import type { ReactNode } from 'react';
import { WEBGL_ADVICE } from '../ui/webgl';
import './pages.css';

const BASE = import.meta.env.BASE_URL;

/** What to try when the browser gives no 3D. Its own settings pages cannot be linked. */
export function NoWebGL() {
  return <ul className="pg-try">{WEBGL_ADVICE.map((x) => <li key={x}>{x}</li>)}</ul>;
}

/** What works without 3D. */
const PLAIN: readonly [name: string, says: string, q: string][] = [
  ['Learn', 'The whole book, with its models.', '?view=learn'],
  ['Research', 'Questions with their answers, and your own experiments.', '?view=workbench'],
  ['Recordings', 'Drives recorded from ROS 2 in Gazebo.', '?view=research'],
];

/** What happened, in one sentence, with COCO beside it, and the one thing to do now; below it whatever else can help. */
function Page({ title, says, go, children, testId, webgl, alert = true, nowhere = false }: { title: string; says: ReactNode; go: ReactNode; children?: ReactNode; testId: string; webgl?: boolean; alert?: boolean; /** an address that leads nowhere */ nowhere?: boolean }) {
  return <main className="rs pg" data-testid={testId} data-webgl={webgl === undefined ? undefined : String(webgl)}>
    <div className="pg-top">{nowhere ? <img data-photo="" src={`${BASE}home/nowhere.webp`} width="1520" height="1120" alt="COCO in an aisle of the Depot. Its path ends at a pallet of cartons." /> : <img src={`${BASE}home/coco.webp`} width="1500" height="1000" alt="" />}<div role={alert ? 'alert' : undefined}><h1>{title}</h1><p>{says}</p><p className="rs-buttons">{go}</p></div></div>
    {children}
  </main>;
}
const Instead = () => <section className="rs-group" aria-labelledby="er-instead"><h2 id="er-instead">What works without it</h2>
  <ul className="rs-list" data-testid="no-webgl-links">{PLAIN.map(([name, says, q]) => <li key={q}><a href={BASE + q}><span className="rs-q">{name}</span><span className="rs-says">{says}</span></a></li>)}</ul></section>;
const Again = () => <><button type="button" className="cl-btn" onClick={() => window.location.reload()}>Load the page again</button><a className="cl-link" href={BASE}>Home</a></>;

/** A page that threw. */
export function PageError({ error }: { error: Error }) {
  if (/webgl/i.test(error.message)) return <Page title="This page needs 3D, and your browser did not give it any" says="Loading the page again often brings it back." go={<Again />} testId="page-error" webgl={false}>
    <section className="rs-group" aria-labelledby="er-try"><h2 id="er-try">If it does not</h2><NoWebGL /></section><Instead /></Page>;
  return <Page title="Something went wrong on this page" says={<>Loading it again usually helps. If it does not, please tell us with <b>Report a problem</b> at the bottom of this page.</>} go={<Again />} testId="page-error">
    <details className="rs-fold pg-what"><summary>What the browser said</summary><pre className="tl-code" tabIndex={0}>{error.message}</pre></details></Page>;
}

/** A browser that cannot run COCO's model at all (no WebAssembly, or no workers). */
export const NoModel = () => <Page title="This browser cannot run COCO’s model" says="Every current browser can, so a newer one will do. In this one you can still read the book." testId="no-model"
  go={<><a className="cl-btn" href={`${BASE}?view=learn`}>Open Learn</a><a className="cl-link" href={`${BASE}?view=help`}>Help</a></>} />;

/** A link whose contents are damaged, or larger than we accept. */
export const BadLink = ({ why }: { why: string }) => <Page title="We cannot open this link" says="A part of it is missing, or was changed on the way. Copy the whole link, or ask for it again." testId="bad-link" nowhere
  go={<a className="cl-btn" href={BASE}>Go to the first page</a>}><details className="rs-fold pg-what"><summary>What is wrong with it</summary><p>{why}</p></details></Page>;

/** An address on this site that leads nowhere. GitHub Pages answers each of them with 404.html, which is this app (tools/build_public_pages.mjs). */
export const NotFound = () => <Page alert={false} nowhere title="There is no page here" says="The address may have a typing mistake, or the page has moved." testId="not-found"
  go={<><a className="cl-btn" href={BASE}>Go to the first page</a><a className="cl-link" href={`${BASE}?view=directory`}>Everything on this site</a></>} />;
