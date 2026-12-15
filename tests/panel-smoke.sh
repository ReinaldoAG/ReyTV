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
python3 - <<'PY'
import ctypes as c
x=c.CDLL("libX11.so.6")
xt=c.CDLL("libXtst.so.6")
x.XOpenDisplay.restype=c.c_void_p
d=c.c_void_p(x.XOpenDisplay(None))
code=x.XKeysymToKeycode(d,x.XStringToKeysym(b"F9"))
for pressed in (1,0): xt.XTestFakeKeyEvent(d,code,pressed,0)
x.XSync(d,0)
PY
timeout 6 xdotool search --sync --onlyvisible --name 'ReyTV .*Controles'
xdotool key Escape
sleep .4
! xdotool search --onlyvisible --name 'ReyTV .*Controles'
kill -0 "$player"
