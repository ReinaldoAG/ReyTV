#!/usr/bin/env bash
# Arrancar el supervisor real con HOME temporal, Chrome simulado y X11 virtual.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
temp=$(mktemp -d)
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_STATE_HOME="$temp/state" XDG_CONFIG_HOME="$temp/config"
export PATH="$HOME/.local/bin:$PATH"
mkdir -p "$HOME/.local/bin" "$XDG_DATA_HOME/reytv"
cp "$root/index.html" "$XDG_DATA_HOME/reytv/"
cp "$root/linux/quick-panel.py" "$root"/linux/reytv-{server,native}.py "$HOME/.local/bin/"
sed -e "s|/usr/local/share/reytv-tv/openbox.xml|$root/linux/openbox-tv.xml|" \
    -e "s|/usr/local/bin/reytv-tv-session|$temp/session|g" "$root/linux/reytv-tv-session" > "$temp/session"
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
check 1 ''
kill -USR1 "$pid"
check 2 ''
echo 'Sesión, F9 sin reinicio e Inicio verificados'
