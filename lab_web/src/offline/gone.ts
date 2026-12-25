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
