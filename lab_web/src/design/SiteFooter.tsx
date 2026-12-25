// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { REPO_BLOB_URL } from '../../site.config';
import { InstallApp } from '../shell/InstallApp';
import { ReportProblem } from '../shell/ReportProblem';
import { openSettings } from '../shell/settings_events';

const BASE = import.meta.env.BASE_URL;
export function SiteFooter() {
  return <footer className="cl-foot">
    <a href="https://gauthamcodes.github.io/" rel="author" data-testid="footer-author">COCO Lab, by Gautham Anil</a>
    <a href={REPO_BLOB_URL + 'CHANGELOG.md'}>Version {__LAB_VERSION__}</a>
    <a href={BASE + '?view=about'}>About</a>
    <a href={BASE + '?view=help'}>Help</a>
    <a href={BASE + '?view=directory'}>All pages</a>
    <button type="button" onClick={openSettings}>Settings</button>
    <a href={BASE + '?view=privacy'}>Privacy</a>
    <a href={BASE + '?view=licences'}>Licences</a>
    <InstallApp />
    <ReportProblem />
  </footer>;
}
