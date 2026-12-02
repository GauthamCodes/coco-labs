// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
export const INTENTS = {
  play: { label: 'Play with a robot', href: '?view=play&game=free&world=depot' },
  learn: { label: 'Learn how robots navigate', href: '?view=learn&lesson=astar-vs-dijkstra' },
  research: { label: 'Answer a research question', href: '?view=workbench' },
  develop: { label: 'Test my own algorithm / connect my ROS 2', href: '?view=workbench&tab=studio' },
} as const;
export type Intent = keyof typeof INTENTS;

export function intentHref(intent: Intent, href: string = INTENTS[intent].href) {
  return import.meta.env.BASE_URL + href + '&intent=' + intent;
}

export function following(intent: Intent) {
  return new URLSearchParams(window.location.search).get('intent') === intent;
}
