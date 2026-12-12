// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.4: "Try it in real ROS 2". Hosted sessions (V6.5) are not running yet (HOSTED_SESSIONS is null), so the
 * button is shown but disabled, says why, and points to running the same stack yourself. It fetches nothing.
 */
import { HOSTED_SESSIONS } from '../../site.config';
const BASE = import.meta.env.BASE_URL;

export function TryRealRos2({ step }: { step: string }) {
  if (!HOSTED_SESSIONS) {
    return <div className="try-real" data-testid={`try-real-${step}`}>
      <button type="button" disabled aria-describedby={`try-real-why-${step}`}>Try it in real ROS 2</button>
      <span id={`try-real-why-${step}`} className="wb-muted">Hosted ROS 2 sessions aren't running yet (<a href={`${BASE}?view=status`}>status</a>).
        You can run COCO's real stack in your own Docker under <a href={`${BASE}?view=live`}>Connect ROS 2</a>.</span>
    </div>;
  }
  return <div className="try-real" data-testid={`try-real-${step}`}>
    {/* opens Play in the Depot (the hosted stack's level) and asks the broker for a session */}
    <a className="wb-primary" href={`${BASE}?view=play&game=free&world=depot&live=hosted`} data-testid={`try-real-go-${step}`}>Try it in real ROS 2</a>
    <span className="wb-muted">Runs in a real Gazebo with Nav2 on a server, for 10 minutes (LIVE, a simulation).</span>
  </div>;
}
