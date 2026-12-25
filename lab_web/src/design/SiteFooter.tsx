// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { REPO_BLOB_URL } from '../../site.config';
import { ReportProblem } from '../shell/ReportProblem';

const BASE = import.meta.env.BASE_URL, REPO = REPO_BLOB_URL.replace(/\/blob\/main\/$/, '');
/** Under every page that is read: who made it, and six ways on. */
export function SiteFooter() {
  return <footer className="cl-foot">
    <a href="https://gauthamcodes.github.io/" rel="author" data-testid="footer-author">COCO Lab, by Gautham Anil</a>
    <a href={BASE + '?view=about'}>About</a>
    <a href={BASE + '?view=help'}>Help</a>
    <a href={BASE + '?view=directory'}>All pages</a>
    <a href={BASE + '?view=privacy'}>Privacy</a>
    <a href={REPO}>GitHub</a>
    <ReportProblem />
  </footer>;
}
