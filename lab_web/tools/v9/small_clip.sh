#!/bin/bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
#
# V9 (2026-12-25): a film for Home at the size it is shown, so that somebody who only reads Home downloads less than
# 1.5 MB in all (tools/v9/first_visit.mjs). 30 pictures a second, a key frame every 120 pictures (a browser lets a film that is
# out of sight sleep, and decodes from the last one before the picture moves again), and the colours named: a player
# that has to guess them shifts them.
#
#   tools/v9/small_clip.sh IN.mp4 OUT.mp4 WIDTH:HEIGHT CRF
#
# The two on Home were made from the full films of commit 727923dd (1280x720 at 60, 1024x800 at 30 pictures a second):
#   git show 727923dd:lab_web/public/home/depot.mp4  > full.mp4 && tools/v9/small_clip.sh full.mp4 public/home/depot.mp4  960:540 32
#   git show 727923dd:lab_web/public/home/gazebo.mp4 > full.mp4 && tools/v9/small_clip.sh full.mp4 public/home/gazebo.mp4 768:600 28
set -euo pipefail
ffmpeg -y -v error -i "$1" -an -vf "fps=30,scale=$3:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p" \
  -c:v libx264 -preset veryslow -crf "$4" -profile:v high -refs 4 -g 120 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart "$2"
