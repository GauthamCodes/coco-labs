// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** What shows that a sentence is true: the file in the repository as a link, and what each kind of evidence means. */
import { REPO_BLOB_URL as REPO } from '../../site.config';

/** What each label means, shown beside it (AGENTS.md, "Evidence classes"). */
export const LABEL_MEANING: Record<string, string> = {
  MEASURED: 'A number from a committed run or measurement.',
  TESTED: 'A property test checks it on every case it generates, in CI.',
  'SIMULATION RESULT': 'The full ROS 2 stack in Gazebo, recorded. A simulation, not a physical robot (none exists).',
  'SIMPLIFIED MODEL': "coco_lab's model, the one running in your browser: measured, but not the stack.",
  ASSUMPTION: 'A value chosen, not measured.',
  INFERENCE: 'Reasoned from the evidence, not measured directly.',
  UNRESOLVED: 'Reproduced but unexplained, or not statistically resolved.',
};

/** GitHub's anchor for a heading (lower case, punctuation dropped, spaces to hyphens). */
export function githubSlug(heading: string): string {
  return heading.replace(/\\/g, '').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}

/** A resolved evidence reference as a link to the committed file. */
export function evidenceHref(resolved: string): string {
  const h = /^docs\/RESULTS\.md > (.*)$/.exec(resolved);
  if (h) return `${REPO}docs/RESULTS.md#${githubSlug(h[1])}`;
  return REPO + resolved.split('::')[0];
}
