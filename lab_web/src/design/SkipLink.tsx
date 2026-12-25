// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect } from 'react';

/** The first stop of the Tab key: past the header, to the page. Seen only while it has the focus. */
export function SkipLink() {
  useEffect(() => {
    const content = document.querySelector<HTMLElement>('#root main, #root [role="main"]');
    if (!content) return;
    if (!content.id) content.id = 'page-content';
    if (!content.hasAttribute('tabindex')) content.tabIndex = -1;
  });
  return <a href="#page-content" className="cl-skip" onClick={(event) => {
    const content = document.getElementById('page-content');
    if (!content) return;
    event.preventDefault();
    content.focus();
    content.scrollIntoView({ block: 'start' });
  }}>Skip to page content</a>;
}
