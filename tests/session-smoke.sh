#!/usr/bin/env bash
# Arrancar el supervisor real con HOME temporal, Chrome simulado y X11 virtual.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
temp=$(mktemp -d)
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_STATE_HOME="$temp/state" XDG_CONFIG_HOME="$temp/config"
# La confirmación se renueva por sustitución atómica como en channels/manager.py.
export REYTV_BOOT=fixture-session
confirm_menu(){
  printf '"%s"\n' "$1" > "$temp/new"
  mv -f "$temp/new" "$temp/heartbeat"
}
confirm_menu "$REYTV_BOOT"
export PATH="$HOME/.local/bin:$PATH"
mkdir -p "$HOME/.local/bin" "$XDG_DATA_HOME/reytv"
cp "$root/index.html" "$XDG_DATA_HOME/reytv/"
cp "$root/linux/quick-panel.py" "$root"/linux/reytv-{server,native}.py "$HOME/.local/bin/"
sed -e "s|/usr/local/share/reytv-tv/openbox.xml|$root/linux/openbox-tv.xml|" \
    -e "s|/usr/local/bin/reytv-tv-session|$temp/session|g" "$root/linux/reytv-tv-session" > "$temp/session"
cat > "$HOME/.local/bin/google-chrome-stable" <<'BROWSER'
#!/usr/bin/env bash
echo "${!#}" >> "$HOME/launches"
xmessage -center -timeout 60 -title "ReyTV fixture" "Chrome simulado" &
app=$!
on_term() {
  if xdotool search --onlyvisible --name '^ReyTV Splash$' >/dev/null; then
    echo covered >> "$HOME/shutdowns"
  fi
  wait "$app" || true
  exit 0
}
trap on_term TERM
wait "$app"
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
splash_id(){
  xdotool search --onlyvisible --name '^ReyTV Splash$'
}
wait_hidden(){
  for i in {1..60}; do
    if ! splash_id >/dev/null; then return 0; fi
    sleep .05
  done
  echo "No se retiró la pantalla de carga"
  return 1
}
check 1 ''
splash=$(splash_id)
startup_window=$splash
size=$(xdotool getdisplaygeometry)
geometry=$(xdotool getwindowgeometry --shell "$splash")
grep -qx "WIDTH=${size% *}" <<< "$geometry"
grep -qx "HEIGHT=${size#* }" <<< "$geometry"
confirm_menu "$REYTV_BOOT"
wait_hidden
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
REYTV_TV_PID="$pid" "$temp/session" --home
check 2 ''
[[ $(cat "$HOME/shutdowns") == covered ]]
# Simular repeticiones del mando y una confirmación ajena. Ni la anterior
# ni la de otra sesión pueden retirar la cortina del segundo navegador.
splash=$(splash_id)
[[ "$splash" == "$startup_window" ]]
for i in 1 2 3; do kill -USR1 "$pid"; sleep .1; done
[[ $(splash_id) == "$splash" ]]
confirm_menu wrong
sleep .25
[[ $(splash_id) == "$splash" ]]
check 2 ''
confirm_menu "$REYTV_BOOT"
wait_hidden
check 2 ''
directory=$(dirname "$(find "$temp/state/reytv" -name show -type p -print -quit)")
mkfifo "$directory/home"
(
  read -r -N1 -t 4 request <>"$directory/home"
  [[ "$request" == 1 ]] || exit 1
  # El menú real confirma tras dos fotogramas. Una respuesta instantánea
  # puede tener la misma marca de tiempo que la solicitud en Linux.
  sleep .04
  confirm_menu "$REYTV_BOOT"
  [[ "$temp/heartbeat" -nt "$directory/armed" ]]
) &
reader=$!
kill -USR1 "$pid"
wait "$reader"
wait_hidden
sleep .2
check 2 ''
echo "Home con confirmación nueva sin reiniciar Chrome OK"
kill -USR1 "$pid"
check 3 ''
confirm_menu "$REYTV_BOOT"
wait_hidden
echo "Recuperación de Home sin respuesta OK"
echo 'Carga X11 reutilizada antes de TERM, tamaño completo, señal nueva y Home repetido OK'
echo 'Sesión, F9 sin reinicio e Inicio verificados'
