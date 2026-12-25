// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';

/** True once the element has come within `margin` of the screen (it never goes back to false). */
export function useSeen<T extends HTMLElement>(margin = '0px', ratio = 0): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting && e.intersectionRatio >= ratio)) setSeen(true); }, { rootMargin: margin, threshold: ratio ? [ratio] : 0 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen, margin, ratio]);
  return [ref, seen];
}

/** A visitor who asked to save data gets the still pictures only. */
export const savesData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
