// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import type { GlossaryTerm } from '../course/types';

const BASE = import.meta.env.BASE_URL;
let terms: Promise<GlossaryTerm[]> | undefined;
export function loadGlossary(): Promise<GlossaryTerm[]> {
  terms ??= fetch(BASE + 'generated/glossary.json', { credentials: 'omit' })
    .then(response => {
      if (!response.ok) throw new Error('The glossary could not load');
      return response.json() as Promise<GlossaryTerm[]>;
    })
    .catch((error: unknown) => { terms = undefined; throw error; });
  return terms;
}
