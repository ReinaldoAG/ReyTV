#!/bin/bash
# El proceso de reproducción simulado no debe cerrarse al usar F9.
set -eu
export REYTV_TV_PID=$$ REYTV_CONTROL=1
python3 linux/reytv-server.py --mouse-overlay &
overlay=$!
trap 'kill "$overlay" "$player" 2>/dev/null || true' EXIT
xmessage -title Streaming -center Playing &
player=$!
sleep 1
python3 tests/send-key.py F9
timeout 6 xdotool search --sync --onlyvisible --name 'ReyTV .*Controles'
sleep .6
xdotool getwindowfocus -f getwindowname || true
python3 tests/send-key.py Escape
for i in {1..25}; do
  if ! xdotool search --onlyvisible --name 'ReyTV .*Controles' >/dev/null; then break; fi
  sleep .1
done
if xdotool search --onlyvisible --name 'ReyTV .*Controles'; then exit 1; fi
kill -0 "$player"
