// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * A view that fails (a 3D stage the browser gives no WebGL, a renderer that throws) shows its
 * fallback instead of taking the whole page down: with no boundary React unmounts the root and
 * the page goes blank (seen on the deployed site in Brave, 2026-10-24, when WebGL was refused).
 * What it shows instead: src/pages/Errors.tsx.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { fallback: (error: Error) => ReactNode; onError?: (error: Error) => void; children: ReactNode };

export class StageBoundary extends Component<Props, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('COCO Lab: a view failed and was replaced by its fallback', error, info.componentStack);
    this.props.onError?.(error);
  }
  render() { return this.state.error ? this.props.fallback(this.state.error) : this.props.children; }
}
