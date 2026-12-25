// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The pages with an address of their own (public_pages.json). Each is a file on the server with its own title, description and
 * picture (tools/build_public_pages.mjs), so a link to it says what it is wherever somebody shares it. `at`: an old address of a page
 * that lives at another one now.
 */
import PAGES from '../public_pages.json';
const BASE = import.meta.env.BASE_URL;

interface PublicPage { path: string; view: string; topic?: string; lesson?: string; question?: string; tab?: string; title?: string; description?: string; image?: string; at?: string }
const pages: readonly PublicPage[] = PAGES;
/** What a path says that an address with a question mark says after it. */
const SAYS = ['view', 'topic', 'lesson', 'question', 'tab'] as const;

export function publicPageFor(pathname: string): PublicPage | undefined {
  if (!`${pathname}/`.startsWith(BASE)) return undefined;
  const path = pathname.slice(BASE.length).replace(/(^|\/)(index\.html)?$/, '');
  return pages.find((page) => page.path === path);
}

export function entryRoute(location: Pick<Location, 'pathname' | 'search'>): URLSearchParams {
  const params = new URLSearchParams(location.search), page = publicPageFor(location.pathname);
  for (const word of SAYS) if (page?.[word] && !params.has(word)) params.set(word, page[word]);
  return params;
}

/** The address worth copying, for a page that has one. An address that says more than which page it is stays as it is. */
export function addressFor(params: URLSearchParams): string | null {
  if ([...params.keys()].some((key) => !(SAYS as readonly string[]).includes(key))) return null;
  const page = pages.find((p) => !p.at && SAYS.every((word) => (p[word] || null) === params.get(word)));
  return page ? BASE + (page.path && `${page.path}/`) : null;
}

/** What the browser's tab, a search engine and a shared link call it. */
export const titleOf = ({ path, title = '' }: Pick<PublicPage, 'path' | 'title'>) => (!path ? `COCO Lab · ${title}` : /COCO Lab/.test(title) ? title : `${title} · COCO Lab`);
