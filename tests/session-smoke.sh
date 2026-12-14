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
cat > "$HOME/.local/bin/google-chrome-stable" <<'BROWSER'
#!/usr/bin/env bash
echo "${!#}" >> "$HOME/launches"
exec xmessage -center -timeout 60 -title "ReyTV fixture" "Chrome simulado"
BROWSER
sed -i '2i echo "session pid=$$ target=${REYTV_TV_PID:-none} command=${1:-start} controls=${REYTV_CONTROL:-none}" >> "$HOME/trace"' "$temp/session"
chmod +x "$temp/session" "$HOME/.local/bin/google-chrome-stable"
"$temp/session" &
pid=$!
cleanup(){
  cat "$temp/trace" || true
  cat "$temp/launches" || true
  grep F9 "$temp"/state/reytv/openbox.* || true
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
xdotool windowactivate --sync "$window"
xdotool getactivewindow getwindowname
sleep .4
xdotool key F9
check 2 '#control'
kill -USR1 "$pid"
check 3 ''
echo 'Sesión, F9 e Inicio verificados'
