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

const PAGES: Record<string, string> = { glossary: 'Glossary', progress: 'My progress', teacher: 'For teachers', verify: 'Completion link', assignment: 'Assignment' };

/** What the browser's tab says. */
export function learnTitle(q: URLSearchParams): string | null {
  const lesson = q.get('lesson'), page = q.get('page');
  return (page && PAGES[page]) ?? chapterOf(lesson)?.title ?? (chapterWriting(lesson) ? WRITE[lesson!].title : null);
}

export async function learnPage(q: URLSearchParams): Promise<ReactNode> {
  const lesson = q.get('lesson'), chapter = q.get('page') ? undefined : chapterOf(lesson);
  if (chapter) {
    const { default: Chapter } = await CHAPTER_PAGES[chapter.id as ChapterId]();
    return <Chapter key={chapter.id} />;
  }
  if (!q.get('page') && chapterWriting(lesson)) { const { default: Write } = await import('./Write'); return <Write key={lesson} id={lesson!} />; }
  if (!lesson && !q.get('page')) { const { default: Contents } = await import('./Contents'); return <Contents />; }
  const { CourseApp } = await import('../course/CourseApp');
  return <CourseApp />;
}
