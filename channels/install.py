"""Instalación explícita desde LXQt. El sistema recibe solo un despachador fijo."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0,str(Path(__file__).resolve().parent))
import manager as m

DISPATCH = """#!/bin/bash
set -eu
legacy=/usr/local/bin/reytv-tv-session.before-channels
if [[ $# != 0 || $EUID == 0 ]]; then exec "$legacy" "$@"; fi
base="$HOME/.local/share/reytv-channels"
if [[ -s "$base/state.json" && -f "$base/hub/supervisor.py" && ! -f "$base/bypass" ]]; then
  /usr/bin/python3 -I "$base/hub/supervisor.py" && exit 0
fi
exec "$legacy"
"""
# Sin interpolación de rutas, código descargado ni entradas de la interfaz.
INSTALL = """set -eu
cd /usr/local/bin
test -x reytv-tv-session
test ! -L reytv-tv-session
if ! test -e reytv-tv-session.before-channels; then
  cp -p reytv-tv-session reytv-tv-session.before-channels
  cmp reytv-tv-session reytv-tv-session.before-channels
fi
test -x reytv-tv-session.before-channels
tmp=$(mktemp .reytv.XXXXXXXX)
trap 'rm -f "$tmp"' EXIT
cat > "$tmp" <<'DISPATCH'
""" + DISPATCH + """DISPATCH
/bin/bash -n "$tmp"
chmod 755 "$tmp"
mv -f "$tmp" reytv-tv-session
"""


def alert(message, ask=False):
    args=["xmessage","-center","-title","ReyTV","-buttons",
          "Cancelar:1,Continuar:0" if ask else "Aceptar:0",message]
    return subprocess.run(args).returncode==0


def install_user(repo, revision):
    m.initialize(repo,revision)
    with m.lock():
        m.require_stable(m.load())
        with tempfile.TemporaryDirectory(dir=m.ROOT) as temp:
            directory=Path(temp)
            for file in ("manager.py","supervisor.py","channels.js"):
                data=m.blob(repo,revision,"channels/"+file)
                if file.endswith(".py"):
                    compile(data,file,"exec")
                (directory/file).write_bytes(data)
            hub=m.ROOT/"hub"
            if not hub.exists():
                directory.rename(hub)
            elif any((hub/p.name).read_bytes()!=p.read_bytes() for p in directory.iterdir()):
                raise m.Problem("Hay otro gestor instalado. Conservamos la instalación anterior.")
        menu=Path(os.environ.get("XDG_DATA_HOME") or m.HOME/".local/share")/"applications"
        menu.mkdir(parents=True,exist_ok=True)
        # El acceso funciona incluso si el módulo gráfico de Beta falla.
        (menu/"reytv-rescue.desktop").write_text(
            "[Desktop Entry]\nType=Application\nName=Volver a ReyTV Estable\n"
            f'Exec=/usr/bin/python3 -I "{hub}/supervisor.py" --rescue\n'
            "Terminal=false\nIcon=edit-undo\nCategories=System;\n")


def main():
    if os.getuid()==0 or not shutil.which("pkexec"):
        alert("Inicia la integración en LXQt como usuario normal con PolicyKit.")
        return
    if not Path("/usr/local/bin/reytv-tv-session").is_file():
        alert("No se detectó el modo TV de ReyTV. No se realizaron cambios.")
        return
    repo=m.BASE.parent
    sha=m.git(repo,"rev-parse","HEAD").decode().strip()
    data=Path(os.environ.get("XDG_DATA_HOME") or m.HOME/".local/share")/"reytv"
    if not (data/"index.html").is_file() or not (m.HOME/".local/bin/reytv-server.py").exists():
        alert("Instala primero Estable desde Actualizaciones.")
        return
    try:
        # El paso de 0.5.1 sustituye cinco archivos. No activar sobre una mezcla.
        for name in ("index.html","linux/reytv-update","linux/reytv-rollback",
                     "linux/reytv-server.py","linux/reytv-native.py"):
            current=data/name if name=="index.html" else m.HOME/".local/bin"/Path(name).name
            if current.read_bytes()!=m.blob(repo,sha,name):
                raise m.Problem("Instalación incompleta")
    except (OSError,m.Problem,subprocess.SubprocessError):
        alert("La actualización inicial no está completa. Revisa Estable antes de integrar.")
        return
    if not alert("Se conservarán Estable y sus datos. Autoriza la integración del lanzador de TV y los componentes de audio y pantalla que falten.",True):
        return
    try:
        install_user(repo,sha)
        packages=[]
        if not shutil.which("pactl"):
            packages.append("pulseaudio-utils")
        if subprocess.run(["/usr/bin/python3","-c","import tkinter"],capture_output=True).returncode:
            packages.append("python3-tk")
        if packages:
            subprocess.run(["pkexec","/usr/bin/apt-get","--no-remove","--no-install-recommends",
                            "-y","install",*packages],check=True)
        subprocess.run(["pkexec","/bin/sh","-c",INSTALL],check=True)
        (m.ROOT/"enabled").touch(mode=0o600)
        alert("Canales integrados. Reinicia y abre Ajustes → Actualizaciones.")
    except (OSError,subprocess.SubprocessError,m.Problem) as error:
        alert(str(error) if isinstance(error,m.Problem) else "No se completó la integración. Revisa conexión y permisos y vuelve a intentar.")


if __name__=="__main__":
    main()
