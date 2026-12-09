// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { REPO_BLOB_URL } from '../../site.config';
import { InstallApp } from './InstallApp';
import { ReportProblem } from './ReportProblem';
import './shell.css';

const BASE = import.meta.env.BASE_URL;
export function AppFooter() {
  return <footer className="app-footer">
    <span>Latest release v{__LAB_VERSION__}</span>
    <a href={REPO_BLOB_URL + 'CHANGELOG.md'}>Changelog</a>
    <a href={BASE + '?view=about'}>About</a>
    <a href={BASE + '?view=privacy'}>Privacy</a>
    <a href={BASE + '?view=licences'}>Licences</a>
    <InstallApp />
    <ReportProblem />
  </footer>;
}
