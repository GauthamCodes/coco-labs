#!/usr/bin/env bash
# The CI rehearsal of measure_8hz.sh (measure-rehearsal.yml): `gh`, answered by a container on the runner instead of a
# Codespace, so every line of the script runs before the one real run. It is put first on PATH under the name `gh`.
# REHEARSAL_WAY=public: the ports open at the second `ports visibility`, as in a real Codespace that is still starting.
# REHEARSAL_WAY=tunnel: they never do, so the script has to use `ports forward`.
# What this can't show: GitHub's own port forwarding.
set -uo pipefail
S="${REHEARSAL_DIR:?}"; FORWARD="${REHEARSAL_FORWARD:?}"; mkdir -p "$S"
case "$*" in
  "codespace create "*)
    docker run -d --rm --name coco --cpus 2 --memory 8g -p 127.0.0.1:18765:8765 -p 127.0.0.1:18766:8766 coco-codespace:ci > "$S/container" || exit 1
    echo ci-container ;;
  "codespace delete "*)
    [ -s "$S/forward.pid" ] && kill "$(cat "$S/forward.pid")" 2>/dev/null
    [ -s "$S/code" ] || docker exec coco cat /tmp/coco/control_code > "$S/code" 2>/dev/null     # for the check that no output holds it
    docker rm -f coco > /dev/null ;;
  "api user/codespaces/ci-container "*) [ "$(docker inspect -f '{{.State.Running}}' coco 2>/dev/null)" = true ] && echo Available || echo Queued ;;
  "api user/codespaces "*) docker ps -q -f 'name=^coco$' | wc -l ;;
  "codespace ssh "*) while [ "$1" != "--" ]; do shift; done; shift; exec docker exec coco bash -c "$*" ;;
  "codespace ports visibility "*)
    echo x >> "$S/asked"
    if [ "${REHEARSAL_WAY:?}" = tunnel ] || [ "$(wc -l < "$S/asked")" -lt 2 ]; then echo "error updating port visibility: port not found"; exit 1; fi
    [ -s "$S/forward.pid" ] || { nohup node "$FORWARD" 8765:18765 8766:18766 > "$S/forward.log" 2>&1 & echo $! > "$S/forward.pid"; } ;;
  "codespace ports forward "*) exec node "$FORWARD" 18865:18765 18866:18766 ;;
  "codespace ports "*) echo '[]' ;;
  *) echo "gh stand-in: not known: $*" >&2; exit 2 ;;
esac
