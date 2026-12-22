// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** The coco-ros2 container on a visitor's own computer: where its bridge listens, and the command that starts it. */
export const DEFAULT_BRIDGE = 'ws://localhost:8765';
export type ContainerLevel = 'depot' | 'arena';
export const dockerCommand = (level: ContainerLevel) => `docker run --rm -p 8765:8765 -p 8766:8766 ghcr.io/gauthamcodes/coco-ros2 --level ${level}`;
export const DOCKER_COMMAND = dockerCommand('depot');
