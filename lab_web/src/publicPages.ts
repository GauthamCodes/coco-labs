// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import PAGES from '../public_pages.json';
const BASE = import.meta.env.BASE_URL;

export function publicPageFor(pathname: string) {
  const path = pathname.slice(BASE.length).replace(/(?:\/index\.html|\/)$/, '');
  return PAGES.find(page => page.path === path);
}

export function entryRoute(location: Pick<Location, 'pathname' | 'search'>): URLSearchParams {
  const params = new URLSearchParams(location.search);
  const page = publicPageFor(location.pathname);
  if (page?.view && !params.has('view')) params.set('view', page.view);
  if (page?.topic && !params.has('topic')) params.set('topic', page.topic);
  return params;
}

export function conceptPath(topic: string): string {
  const page = PAGES.find(page => page.topic === topic);
  return page ? `${BASE}${page.path}/` : `${BASE}?view=concepts`;
}
