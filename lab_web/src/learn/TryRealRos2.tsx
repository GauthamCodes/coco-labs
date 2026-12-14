// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.4: "Try it in real ROS 2". V7.2: with no hosted server it leads to the Run real ROS 2 guide (a free Codespace).
 * It fetches nothing.
 */
import { HOSTED_SESSIONS } from '../../site.config';
import { RUN_REAL_ROS2_HREF } from '../shell/ModelLine';
const BASE = import.meta.env.BASE_URL;

export function TryRealRos2({ step }: { step: string }) {
  if (!HOSTED_SESSIONS) {
    // V7.2: no hosted server (V7: no paid hosting); the visitor's own free Codespace runs the same stack
    return <div className="try-real" data-testid={`try-real-${step}`}>
      <a className="wb-primary" href={RUN_REAL_ROS2_HREF} data-testid={`try-real-go-${step}`}>Try it in real ROS 2</a>
      <span className="wb-muted">Free, in your own GitHub Codespace: real Gazebo with Nav2 (LIVE, a simulation).</span>
    </div>;
  }
  return <div className="try-real" data-testid={`try-real-${step}`}>
    {/* opens Play in the Depot (the hosted stack's level) and asks the broker for a session */}
    <a className="wb-primary" href={`${BASE}?view=play&game=free&world=depot&live=hosted`} data-testid={`try-real-go-${step}`}>Try it in real ROS 2</a>
    <span className="wb-muted">Runs in a real Gazebo with Nav2 on a server, for 10 minutes (LIVE, a simulation).</span>
  </div>;
}
