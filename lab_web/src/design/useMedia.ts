// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';

/** Whether the screen is like `query` says, for what a stylesheet can't do alone. */
export function useMedia(query: string): boolean {
  const [media] = useState(() => (typeof matchMedia === 'undefined' ? null : matchMedia(query))), [is, setIs] = useState(!!media?.matches);
  useEffect(() => { const on = () => setIs(!!media?.matches); media?.addEventListener('change', on); return () => media?.removeEventListener('change', on); }, [media]);
  return is;
}

/** As narrow as the stylesheets' phone layout: for a table that shows fewer columns there. */
export const useNarrow = () => useMedia('(max-width: 699px)');
