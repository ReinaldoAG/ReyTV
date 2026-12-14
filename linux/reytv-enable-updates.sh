#!/usr/bin/env bash
# Habilita las actualizaciones gráficas en una instalación existente de ReyTV.
# Todo se instala en la cuenta actual: NO usa sudo ni toca particiones.
set -euo pipefail

if [[ "$(id -u)" -eq 0 ]]; then
  echo 'Abre tu sesión normal de ReyTV; no ejecutes este instalador como root.' >&2
  exit 1
fi
for program in curl python3 git; do
  command -v "$program" >/dev/null || {
    echo "Falta $program en el dispositivo." >&2
    exit 1
  }
done

TEMP="$(mktemp -d)"
trap 'rm -rf -- "$TEMP"' EXIT
echo 'Descargando una única revisión de ReyTV por HTTPS...'
git -c fetch.fsckObjects=true clone -q --depth 1 -b main https://github.com/ReinaldoAG/ReyTV.git "$TEMP"
for script in reytv-launch reytv-update reytv-rollback; do bash -n "$TEMP/linux/$script"; done
python3 -m py_compile "$TEMP/linux/reytv-server.py" "$TEMP/linux/reytv-native.py"
if ! grep -Fq '<title>ReyTV' "$TEMP/index.html" || ! grep -Fq '</html>' "$TEMP/index.html"; then
  echo 'El menú descargado no parece válido. No se ha instalado nada.' >&2
  exit 1
fi

BIN="$HOME/.local/bin"
APP="${XDG_DATA_HOME:-$HOME/.local/share}/reytv"
STATE="${XDG_STATE_HOME:-$HOME/.local/state}/reytv"
AUTOSTART="${XDG_CONFIG_HOME:-$HOME/.config}/autostart"
SERVICES="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
install -d -m 0755 "$BIN" "$APP" "$STATE" "$AUTOSTART" "$SERVICES"

if [[ -f "$APP/index.html" ]] && ! cmp -s "$APP/index.html" "$TEMP/index.html"; then
  cp -p -- "$APP/index.html" "$STATE/previous-index.html"
  if [[ -f "$STATE/current.sha" ]]; then
    cp -p -- "$STATE/current.sha" "$STATE/previous.sha"
  else
    printf '%s\n' 'initial-install' > "$STATE/previous.sha"
  fi
fi

install -m 0755 "$TEMP/linux/reytv-launch" "$BIN/reytv"
install -m 0755 "$TEMP/linux/reytv-update" "$BIN/reytv-update"
install -m 0755 "$TEMP/linux/reytv-rollback" "$BIN/reytv-rollback"
install -m 0644 "$TEMP/linux/reytv-server.py" "$BIN/reytv-server.py"
install -m 0644 "$TEMP/linux/reytv-native.py" "$BIN/reytv-native.py"
install -m 0644 "$TEMP/index.html" "$APP/index.html"
install -m 0644 "$TEMP/linux/systemd/reytv-update.service" "$SERVICES/reytv-update.service"
install -m 0644 "$TEMP/linux/systemd/reytv-update.timer" "$SERVICES/reytv-update.timer"

# Esta entrada de usuario sustituye a la que venía preinstalada en la ISO.
printf '[Desktop Entry]\nType=Application\nName=ReyTV\nExec=%s/reytv\nTerminal=false\nX-GNOME-Autostart-enabled=true\n' \
  "$BIN" > "$AUTOSTART/reytv.desktop"

install -d -m 0700 "$APP/experience"
install -m 0644 "$TEMP"/experience/{*.js,manifest.json} "$APP/experience/"
git -C "$TEMP" rev-parse HEAD > "$STATE/current.sha"

if command -v systemctl >/dev/null 2>&1; then
  systemctl --user daemon-reload || true
  systemctl --user enable --now reytv-update.timer || true
fi

echo
echo 'Actualizador instalado. Reinicia el Chromebox una vez para activarlo.'
echo 'Después abre ReyTV > Ajustes > Actualizaciones.'
