// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: the pages of Learn, each loaded when it is asked for: the contents, a chapter, something to write, and the pages about them. */
import type { ComponentType, ReactNode } from 'react';
import { chapterOf, chapterWriting, WRITE, type ChapterId } from './chapters';

type Page = { default: ComponentType<{ at?: string | null }> };
const CHAPTER_PAGES: Record<ChapterId, () => Promise<Page>> = {
  'two-wheels': () => import('./Wheels'),
  laser: () => import('./Laser'),
  'chicken-and-egg': () => import('./Mapping'),
  'drift-and-kidnap': () => import('./Where'),
  'astar-vs-dijkstra': () => import('./AstarLesson'),
  'why-paths-keep-distance': () => import('./Walls'),
  'what-controllers-optimise': () => import('./Follow'),
  'replan-or-repair': () => import('./Blocked'),
  'stop-wins': () => import('./Moving'),
  'which-bay-first': () => import('./Bays'),
  grasping: () => import('./Grasp'),
  fleet: () => import('./Fleet'),
  'read-a-recording': () => import('./Detective'),
  'topics-and-frames': () => import('./Talk'),
};

type AboutPage = 'Writing' | 'Glossary' | 'Progress' | 'Teacher' | 'Verify' | 'AssignmentPage';
const PAGES: Record<string, { title: string; page: AboutPage }> = {
  write: { title: 'Write it yourself', page: 'Writing' }, glossary: { title: 'What the words mean', page: 'Glossary' }, progress: { title: 'Your progress', page: 'Progress' }, teacher: { title: 'For teachers', page: 'Teacher' },
  verify: { title: 'What somebody has done', page: 'Verify' }, assignment: { title: 'Something to do', page: 'AssignmentPage' },
};

/** What the browser's tab says. */
export function learnTitle(q: URLSearchParams): string | null {
  const lesson = q.get('lesson'), about = PAGES[q.get('page') ?? ''];
  return about?.title ?? chapterOf(lesson)?.title ?? (chapterWriting(lesson) ? WRITE[lesson!].title : null);
}

export async function learnPage(q: URLSearchParams): Promise<ReactNode> {
  const lesson = q.get('lesson'), about = PAGES[q.get('page') ?? ''], chapter = chapterOf(lesson);
  if (about) { const Page = (await import('./About'))[about.page]; return <Page />; }
  if (chapter) { const { default: Chapter } = await CHAPTER_PAGES[chapter.id as ChapterId](); return <Chapter key={chapter.id} />; }
  if (chapterWriting(lesson)) { const { default: Write } = await import('./Write'); return <Write key={lesson} id={lesson!} />; }
  const { default: Contents } = await import('./Contents');
  return <Contents />;
}
