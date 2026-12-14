#!/usr/bin/env bash
# Arrancar el supervisor real con HOME temporal, Chrome simulado y X11 virtual.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
temp=$(mktemp -d)
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_STATE_HOME="$temp/state" XDG_CONFIG_HOME="$temp/config"
export PATH="$HOME/.local/bin:$PATH"
mkdir -p "$HOME/.local/bin" "$XDG_DATA_HOME/reytv"
cp "$root/index.html" "$XDG_DATA_HOME/reytv/"
cp "$root"/linux/reytv-{server,native}.py "$HOME/.local/bin/"
sed -e "s|/usr/local/share/reytv-tv/openbox.xml|$root/linux/openbox-tv.xml|" \
    -e "s|/usr/local/bin/reytv-tv-session|$temp/session|g" "$root/linux/reytv-tv-session" > "$temp/session"
sed -i '/^    last_control = 0/a\    print("control key",control_key,controls,pid,flush=True)
 /if event.type==2 and controls/a\                    print("F9 received",flush=True)' "$HOME/.local/bin/reytv-server.py"
cat > "$HOME/.local/bin/google-chrome-stable" <<'BROWSER'
#!/usr/bin/env bash
echo "${!#}" >> "$HOME/launches"
exec xmessage -center -timeout 60 -title "ReyTV fixture" "Chrome simulado"
BROWSER
chmod +x "$temp/session" "$HOME/.local/bin/google-chrome-stable"
"$temp/session" &
pid=$!
cleanup(){
  cat "$temp/launches" || true
  kill "$pid" 2>/dev/null || true
  wait "$pid" || true
  cat "$temp/state/reytv/tv-session.log" || true
  rm -rf -- "$temp"
}
trap cleanup EXIT
check(){
  for i in {1..100}; do
    if [[ -e "$temp/launches" ]] && [[ $(wc -l < "$temp/launches") == "$1" ]]; then
      [[ $(tail -1 "$temp/launches") == "http://127.0.0.1:18763/index.html?tv=1$2" ]]
      return
    fi
    sleep .1
  done
  return 1
}
check 1 ''
for i in {1..50}; do
  if window=$(xdotool search --onlyvisible --name "^ReyTV fixture$"); then break; fi
  sleep .1
done
for i in {1..100}; do
  if xprop -root _NET_SUPPORTED | grep -q _NET_ACTIVE_WINDOW; then break; fi
  sleep .1
done
timeout 5 xdotool windowactivate --sync "$window"
xdotool getactivewindow getwindowname
sleep 1
xdotool key --clearmodifiers F9
sleep 1
if [[ $(wc -l < "$temp/launches") == 1 ]]; then
  pstree -p "$pid" || true
  ls "$XDG_STATE_HOME/reytv"
  xmodmap -pk | grep -w F9 || true
  python3 - <<'PYTEST'
import ctypes as c
x=c.CDLL("libX11.so.6")
xt=c.CDLL("libXtst.so.6")
x.XOpenDisplay.restype=c.c_void_p
d=c.c_void_p(x.XOpenDisplay(None))
code=x.XKeysymToKeycode(d, x.XStringToKeysym(b"F9"))
for pressed in (1,0): xt.XTestFakeKeyEvent(d,code,pressed,0)
x.XSync(d,0)
PYTEST
fi
check 2 '#control'
kill -USR1 "$pid"
check 3 ''
echo 'Sesión, F9 e Inicio verificados'
