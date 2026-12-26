// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { REPO_BLOB_URL } from '../../site.config';

const BASE = import.meta.env.BASE_URL, REPO = REPO_BLOB_URL.replace(/\/blob\/main\/$/, '');
/** Under every page that is read: who made it, and three ways on (V10). All pages, Privacy and a way to report a problem are in Help. */
export function SiteFooter() {
  return <footer className="cl-foot">
    <a href="https://gauthamcodes.github.io/" rel="author" data-testid="footer-author">COCO Lab, by Gautham Anil</a>
    <a href={BASE + '?view=about'}>About</a>
    <a href={BASE + '?view=help'}>Help</a>
    <a href={REPO}>GitHub</a>
  </footer>;
}
