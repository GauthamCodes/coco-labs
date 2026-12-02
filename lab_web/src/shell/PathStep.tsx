// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { type ReactNode } from 'react';
import { following, INTENTS, type Intent } from './intent';
import './path_step.css';

export function PathStep({ intent, step, children }: { intent: Intent; step: string; children?: ReactNode }) {
  if (!following(intent)) return null;
  return <nav className="intent-step" aria-label={INTENTS[intent].label}>
    <a href={import.meta.env.BASE_URL}>Choose a goal</a>
    <span aria-current="step">You are here · <strong>{step}</strong></span>
    {children}
  </nav>;
}
