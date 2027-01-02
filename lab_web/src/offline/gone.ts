// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * A page that was open while a new version was published, and that has no offline copy: the files of its own version are gone from
 * the server, so the next page it opens cannot load. The address is already that page's, so loading it once brings it in the
 * new version. (With a copy the service worker answers from the open page's own build: updates.ts.) Nothing is lost: a drive and
 * a page that runs the model do have a copy.
 */
const GONE = /dynamically imported module|importing a module script failed|unable to preload css/i;

/** Load the address again, if a file of this version is missing and that has not been tried yet. */
export function loadedAgain(error: unknown, w: Pick<Window, 'history' | 'navigator'> & { location: Pick<Location, 'reload'> } = window): boolean {
  if (!GONE.test(String((error as Error)?.message ?? error)) || w.navigator.onLine === false) return false;
  const state = w.history.state as { cocoAgain?: boolean } | null;   // kept over a reload, and only for this entry of the history
  if (state?.cocoAgain) return false;
  w.history.replaceState({ ...state, cocoAgain: true }, '');
  w.location.reload();
  return true;
}

/** A page was shown: the next file that goes missing, after the next deploy, may load the address again (QA 2026-12-29: it stayed marked). */
export function loadedFine(w: Pick<Window, 'history'> = window): void {
  const state = w.history.state as { cocoAgain?: boolean } | null;
  if (!state?.cocoAgain) return;
  const { cocoAgain: _, ...rest } = state;
  w.history.replaceState(rest, '');
}

/**
 * V10: fetch a page's program before anybody asks for it. Leaving in that moment, or a line that fails, breaks it off, and that is no error: the press fetches it then.
 * Only its styles are asked for once more here, because Vite asks for a file of styles only once, and the page would open without them.
 */
export function ahead(load: () => Promise<unknown>, doc: Pick<Document, 'createElement' | 'head'> = document): void {
  load().catch((e: unknown) => {
    const styles = /unable to preload css for (\S+)/i.exec(String((e as Error)?.message ?? e))?.[1];
    if (styles) doc.head.append(Object.assign(doc.createElement('link'), { rel: 'stylesheet', href: styles }));
  });
}
