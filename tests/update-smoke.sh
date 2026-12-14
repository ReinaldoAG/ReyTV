#!/usr/bin/env bash
# Prueba local, sin GitHub, de actualización, bloqueo tras rollback y restauración.
set -euo pipefail

PROJECT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
TEST_ROOT="$(mktemp -d)"
trap 'rm -r -- "$TEST_ROOT"' EXIT

mkdir -p "$TEST_ROOT/source" "$TEST_ROOT/data/reytv" "$TEST_ROOT/cache" "$TEST_ROOT/state"
git init -q -b main "$TEST_ROOT/source"
cp "$PROJECT/index.html" "$TEST_ROOT/source/index.html"
cp "$PROJECT/index.html" "$TEST_ROOT/data/reytv/index.html"
cp -r "$PROJECT/experience" "$TEST_ROOT/source/"
mkdir -p "$TEST_ROOT/source/linux"
cp "$PROJECT"/linux/reytv-{rollback,update,server.py,native.py} "$TEST_ROOT/source/linux/"
git -C "$TEST_ROOT/source" add .
git -C "$TEST_ROOT/source" -c user.name='ReyTV Tests' -c user.email='tests@local.invalid' commit -qm 'Versión inicial'

export XDG_DATA_HOME="$TEST_ROOT/data"
export XDG_STATE_HOME="$TEST_ROOT/state"
export XDG_CACHE_HOME="$TEST_ROOT/cache"
export HOME="$TEST_ROOT/home"
mkdir -p "$HOME"
git config --global "url.$TEST_ROOT/source.insteadOf" https://github.com/ReinaldoAG/ReyTV.git

# El primer paquete incluye los servicios y establece la revisión local.
bash "$PROJECT/linux/reytv-update"
cp "$TEST_ROOT/state/reytv/current.sha" "$TEST_ROOT/initial"
bash "$PROJECT/linux/reytv-update"
cmp "$TEST_ROOT/initial" "$TEST_ROOT/state/reytv/current.sha"

# Una actualización real crea respaldo y cambia la interfaz.
sed -i 's/ReyTV · 1\.0\.0/ReyTV · 1.0.1/' "$TEST_ROOT/source/index.html"
git -C "$TEST_ROOT/source" add index.html
git -C "$TEST_ROOT/source" -c user.name='ReyTV Tests' -c user.email='tests@local.invalid' commit -qm 'Versión nueva'
bash "$PROJECT/linux/reytv-update"
grep -Fq 'ReyTV · 1.0.1' "$TEST_ROOT/data/reytv/index.html"
grep -Fq 'ReyTV · 1.0.0' "$TEST_ROOT/state/reytv/previous-bundle/index.html"

# Rollback y protección ante reinstalación de la versión revertida.
bash "$PROJECT/linux/reytv-rollback"
grep -Fq 'ReyTV · 1.0.0' "$TEST_ROOT/data/reytv/index.html"
bash "$PROJECT/linux/reytv-update"
grep -Fq 'ReyTV · 1.0.0' "$TEST_ROOT/data/reytv/index.html"

echo 'Actualización y rollback: pruebas OK.'
