// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect } from 'react';
import './shell.css';

export function AccessibleEntry() {
  useEffect(() => {
    const content = document.querySelector<HTMLElement>('#root main, #root [role="main"]')
      ?? document.querySelector<HTMLElement>('#root > .g1, #root > .app');
    if (!content) return;
    if (!content.id) content.id = 'page-content';
    if (!content.hasAttribute('tabindex')) content.tabIndex = -1;
  });
  return <a href="#page-content" className="skip-content" onClick={event => {
    const content = document.getElementById('page-content');
    if (!content) return;
    event.preventDefault();
    content.focus();
    content.scrollIntoView({ block: 'start' });
  }}>Skip to page content</a>;
}
