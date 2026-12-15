"""Paquetes de usuario, referencias y API del gestor de canales v1."""
from contextlib import contextmanager
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import tempfile
import threading
import time

BASE = Path(__file__).resolve().parent
HOME = Path.home()
ROOT = HOME/".local/share/reytv-channels"
CONFIG = Path(os.environ.get("XDG_CONFIG_HOME") or HOME/".config")/"reytv"
STATE = ROOT/"state.json"
REPO = "https://github.com/ReinaldoAG/ReyTV.git"
REFS = {"stable":"main", "beta":"integration/living-room-beta"}
COMMON = ("channel.json", "index.html", "linux/reytv-server.py", "linux/reytv-native.py",
          "linux/reytv-tv-session")
EXTRA = {"stable":(), "beta":("linux/quick-panel.py","experience/manifest.json",
         "experience/catalog.js","experience/netflix.js","experience/prime.js","experience/youtube.js")}
MIB = 1024**2
SHA = re.compile("[0-9a-f]{40}")
PROGRESS = ""
CHECKS = {}


class Problem(Exception):
    pass


def atomic(target, value):
    target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as fp:
        tmp = Path(fp.name)
        try:
            fp.write(json.dumps(value, ensure_ascii=False).encode())
            fp.flush()
            os.fsync(fp.fileno())
            os.replace(tmp,target)
            sync(target.parent)
        finally:
            tmp.unlink(missing_ok=True)


def sync(folder):
    fd = os.open(folder, os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


@contextmanager
def lock():
    ROOT.mkdir(mode=0o700,parents=True,exist_ok=True)
    with (ROOT/"lock").open("a") as fp:
        try:
            fcntl.flock(fp,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            raise Problem("Otra operación en curso. Espera unos segundos.") from None
        yield


def load():
    return json.loads(STATE.read_text())


def record(state, message):
    state["log"] = ([time.strftime("%d/%m %H:%M  ")+message]+state.get("log",[]))[:12]
    atomic(STATE,state)


def profile(channel):
    return CONFIG/"chrome-profile" if channel=="stable" else ROOT/channel/"profile"


def space(channel, size=0):
    # Margen para objetos temporales de Git, el sistema y un perfil separado.
    required = 192*MIB + size*2
    if channel!="stable" and not profile(channel).exists():
        required += 384*MIB
    if shutil.disk_usage(ROOT).free < required:
        raise Problem(f"Espacio insuficiente. Deja al menos {(required+MIB-1)//MIB} MB libres.")


def git(directory, *args):
    return subprocess.run(["git","-C",str(directory),"-c","fetch.fsckObjects=true",
                           "-c","core.hooksPath=/dev/null",*args],
                          env=dict(os.environ,GIT_TERMINAL_PROMPT="0"),
                          stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True,timeout=75).stdout


def metadata(raw, channel):
    data = json.loads(raw)
    if (data.get("protocol")!=1 or data.get("channel")!=channel or
        not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+(?:-[a-z0-9.]+)?",data.get("version",""))):
        raise Problem("Esta versión necesita otro gestor. Mantén Estable.")
    return data["version"]


def fetch(repo, channel, expected=None):
    git(repo,"init","-q","--bare")
    git(repo,"fetch","--quiet","--depth=1","--no-tags",REPO,"refs/heads/"+REFS[channel])
    revision = git(repo,"rev-parse","FETCH_HEAD^{commit}").decode().strip()
    if not SHA.fullmatch(revision) or expected and revision!=expected:
        raise Problem("La versión cambió. Busca actualizaciones otra vez.")
    return revision


def blob(repo, revision, name):
    key = revision+":"+name
    size = int(git(repo,"cat-file","-s",key))
    if not 0 < size <= 512*1024:
        raise Problem("Paquete incompleto o demasiado grande.")
    data = git(repo,"cat-file","blob",key)
    oid = hashlib.sha1(f"blob {size}\0".encode()+data).hexdigest()
    if len(data)!=size or oid!=git(repo,"rev-parse",key).decode().strip():
        raise Problem("Descarga dañada. Intenta de nuevo.")
    return data


def inspect(repo, channel, revision):
    return {"sha":revision,"version":metadata(blob(repo,revision,"channel.json"),channel)}


def read_package(repo, channel, revision):
    if not SHA.fullmatch(revision):
        raise Problem("Revisión incorrecta.")
    files = {name:blob(repo,revision,name) for name in COMMON+EXTRA[channel]}
    version = metadata(files["channel.json"],channel)
    if b"reytv-rendered" not in files["index.html"] or b"</html>" not in files["index.html"]:
        raise Problem("La pantalla de inicio está incompleta.")
    for name,data in files.items():
        if name.endswith(".py"):
            compile(data,name,"exec")
    subprocess.run(["bash","-n"],input=files["linux/reytv-tv-session"],check=True,capture_output=True)
    if channel=="beta":
        extension = json.loads(files["experience/manifest.json"])
        if extension.get("manifest_version")!=3 or extension.get("permissions") or extension.get("host_permissions"):
            raise Problem("Extensión incompatible.")
    return files, version


def path(channel, revision):
    if channel not in REFS or not SHA.fullmatch(revision):
        raise Problem("Revisión inválida.")
    return ROOT/channel/revision


def valid(channel, package):
    try:
        folder = path(channel,package["sha"])
        if folder.is_symlink() or set(package["hashes"])!=set(COMMON+EXTRA[channel]):
            return False
        for name,digest in package["hashes"].items():
            item = folder/name
            if item.is_symlink() or not item.resolve().is_relative_to(folder) or hashlib.sha256(item.read_bytes()).hexdigest()!=digest:
                return False
        return metadata((folder/"channel.json").read_bytes(),channel)==package["version"]
    except (OSError,ValueError,KeyError,TypeError,AttributeError,Problem):
        return False


def stage(repo, channel, revision):
    files,version = read_package(repo,channel,revision)
    space(channel,sum(map(len,files.values())))
    dest = path(channel,revision)
    dest.parent.mkdir(exist_ok=True,mode=0o700)
    info = {"sha":revision,"version":version,
            "hashes":{n:hashlib.sha256(d).hexdigest() for n,d in files.items()}}
    if valid(channel,info):
        return info
    if dest.exists():
        raise Problem("Revisión local dañada. Conserva Estable y busca una versión nueva.")
    with tempfile.TemporaryDirectory(dir=ROOT,prefix=".stage-") as tmp:
        tree = Path(tmp)/"release"
        for name,data in files.items():
            target = tree/name
            target.parent.mkdir(parents=True,exist_ok=True)
            with target.open("xb") as fp:
                fp.write(data)
                fp.flush()
                os.fsync(fp.fileno())
            sync(target.parent)
        sync(tree)
        tree.rename(dest)
        sync(dest.parent)
    if not valid(channel,info):
        raise Problem("No se pudo verificar el paquete.")
    return info


def initialize(repo, revision):
    with lock():
        if STATE.exists():
            return load()
        stable = stage(repo,"stable",revision)
        state = {"active":"stable","good":{"stable":stable},"factory":stable,
                 "installed":{"stable":stable},"previous":{},"attempts":0}
        atomic(ROOT/"rescue.json",stable)
        record(state,"Estable preparada")
        return state


def cleanup(state, channel):
    keep = {entry["sha"] for section in ("good","installed","previous")
            if (entry:=state[section].get(channel))}
    keep.add(state["factory"]["sha"])
    for item in (ROOT/channel).iterdir():
        if SHA.fullmatch(item.name) and item.name not in keep and item.is_dir() and not item.is_symlink():
            shutil.rmtree(item,ignore_errors=True)


def compatible():
    if not shutil.which("pactl") or subprocess.run(
            ["/usr/bin/python3","-c","import tkinter"],capture_output=True).returncode:
        raise Problem("Faltan componentes. Ejecuta Integrar canales ReyTV desde LXQt.")


def require_stable(state):
    if not valid("stable",state["good"]["stable"]):
        raise Problem("Repara Estable desde mantenimiento antes de continuar.")


def operate(action,channel):
    global PROGRESS
    if channel not in REFS or action not in ("check","install","activate","return","rollback"):
        raise Problem("Acción de canal no válida.")
    with lock():
        state = load()
        if state.get("trial") or state.get("next"):
            raise Problem("Hay un cambio pendiente. Espera al reinicio.")
        require_stable(state)
        if action=="install" and channel!="stable":
            compatible()
        if action in ("check","install"):
            space(channel)
            for stale in ROOT.glob(".stage-*"):
                if stale.is_dir() and not stale.is_symlink():
                    shutil.rmtree(stale)
            expected = CHECKS.get(channel)
            if action=="install" and not expected:
                raise Problem("Busca una versión antes de instalar.")
            PROGRESS="Descargando…" if action=="install" else "Buscando versiones…"
            with tempfile.TemporaryDirectory(dir=ROOT,prefix=".stage-") as tmp:
                repo=Path(tmp)
                revision=fetch(repo,channel,expected["sha"] if action=="install" else None)
                PROGRESS="Verificando archivos…"
                if action=="check":
                    CHECKS[channel]=inspect(repo,channel,revision)
                    return "Consulta completa"
                package=stage(repo,channel,revision)
                PROGRESS="Guardando versión…"
                state["installed"][channel]=package
                record(state,"Instalada "+package["version"])
                cleanup(state,channel)
                return "Versión verificada. Ya puedes activarla."
        if action=="return":
            channel="stable"
            package=state["good"][channel]
        elif action=="rollback":
            package=state["previous"].get(channel)
        else:
            package=state["installed"].get(channel)
        if not package or not valid(channel,package):
            raise Problem("Versión no disponible. Comprueba las actualizaciones.")
        if channel!="stable":
            space(channel)
            compatible()
        state["next"]={"channel":channel,"package":package}
        record(state,"Cambio solicitado · "+package["version"])
        return "Iniciando sesión…"


def report():
    state=load()
    channels={}
    for key in REFS:
        pkg=state["installed"].get(key,{})
        channels[key]={"version":pkg.get("version"),"sha":pkg.get("sha"),
                       "available":CHECKS.get(key),"rollback":key in state["previous"],
                       "goodSha":state["good"].get(key,{}).get("sha")}
    return {"active":state["active"],"running":os.environ.get("REYTV_CHANNEL"),
            "runningSha":Path(os.environ.get("REYTV_SLOT","")).name,"version":os.environ.get("REYTV_VERSION"),"channels":channels,
            "log":state["log"],"progress":PROGRESS,"space":shutil.disk_usage(ROOT).free//MIB}


def request(handler):
    global PROGRESS
    try:
        body=json.loads(handler.rfile.read(int(handler.headers["Content-Length"])))
        if type(body)!=dict:
            raise Problem("Solicitud inválida.")
        if set(body)=={"ready"} and body["ready"]==os.environ["REYTV_BOOT"]:
            atomic(ROOT/"heartbeat",body["ready"])
            handler._send(200,{"ok":True})
            return
        if set(body)!={"action","channel"} or not all(type(v)==str for v in body.values()):
            raise Problem("Operación no permitida.")
        message=operate(**body)
        switch=body["action"] in ("activate","return","rollback")
        try:
            handler._send(200,{"message":message,"switch":switch})
        finally:
            if switch:
                threading.Timer(.4,os.kill,args=(int(os.environ["REYTV_TV_PID"]),signal.SIGTERM)).start()
    except Exception as error:
        message=str(error) if isinstance(error,Problem) else "No se completó. Comprueba Internet, espacio y compatibilidad."
        try:
            with lock():
                record(load(),message)
        except (OSError,Problem,ValueError):
            pass
        handler._send(400,{"error":message})
    finally:
        PROGRESS=""
