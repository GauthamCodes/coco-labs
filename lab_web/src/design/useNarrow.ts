// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';

/** Whether the screen is as narrow as the stylesheets' phone layout (699 px): for a table that shows fewer columns there. */
export function useNarrow(): boolean {
  const [query] = useState(() => (typeof matchMedia === 'undefined' ? null : matchMedia('(max-width: 699px)'))), [narrow, setNarrow] = useState(!!query?.matches);
  useEffect(() => { const on = () => setNarrow(!!query?.matches); query?.addEventListener('change', on); return () => query?.removeEventListener('change', on); }, [query]);
  return narrow;
}
