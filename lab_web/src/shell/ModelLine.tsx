// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V7.1: the honest line shown wherever the browser model drives COCO: "Browser model, not ROS 2", with one tap to
 * run the real stack. One constant says where that tap goes, so every page sends visitors to the same place.
 */
const BASE = import.meta.env.BASE_URL;

/** Where "Run real ROS 2" leads: the page that explains every way to run COCO's real ROS 2 stack. */
export const RUN_REAL_ROS2_HREF = `${BASE}?view=live`;

export function ModelLine({ where, onRun }: { where: string; onRun?: () => void }) {
  return <p className="v7-model-line" data-testid={`v7-model-line-${where}`} role="note">
    <span>Browser model, not ROS 2</span>
    {onRun
      ? <button type="button" className="link" data-testid={`v7-run-real-${where}`} onClick={onRun}>Run real ROS 2</button>
      : <a data-testid={`v7-run-real-${where}`} href={RUN_REAL_ROS2_HREF}>Run real ROS 2</a>}
  </p>;
}
