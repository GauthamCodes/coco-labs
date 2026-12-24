// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * A table or a block of code that may be wider than the screen: it scrolls by itself, and when it does, a keyboard can
 * reach it (WCAG 2.1.1). When everything fits, it is no stop for the Tab key.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Scroll({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [wide, setWide] = useState(false);
  useEffect(() => {
    const el = box.current!;
    const see = () => setWide(el.scrollWidth > el.clientWidth + 1);
    const size = new ResizeObserver(see);
    size.observe(el);
    for (const child of el.children) size.observe(child);
    return () => size.disconnect();
  }, []);
  return <div ref={box} className={`rs-scroll ${className}`.trim()} {...(wide ? { tabIndex: 0, role: 'region', 'aria-label': label } : {})}>{children}</div>;
}
