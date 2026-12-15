"""Supervisor de sesión X11. Se ejecuta como usuario una vez por sesión."""
import json
import os
import secrets
import signal
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parent))
import manager as m

LEGACY = "/usr/local/bin/reytv-tv-session.before-channels"


def recover(reason):
    with m.lock():
        try:
            state=m.load()
            stable=state["good"]["stable"]
            if not m.valid("stable",stable):
                raise ValueError()
        except (OSError,ValueError,KeyError,TypeError):
            stable=json.loads((m.ROOT/"rescue.json").read_text())
            if not m.valid("stable",stable):
                raise m.Problem("No hay copia de rescate verificada.")
            state={"good":{"stable":stable},"installed":{"stable":stable},
                   "previous":{},"factory":stable}
        for key in ("trial","next"):
            state.pop(key,None)
        state.update(active="stable",attempts=0)
        m.record(state,reason+" · Estable")


def begin():
    with m.lock():
        state=m.load()
        if state.get("trial"):
            raise m.Problem("Arranque interrumpido")
        m.require_stable(state)
        change=state.pop("next",None)
        key=change["channel"] if change else state["active"]
        package=change["package"] if change else state["good"][key]
        if not m.valid(key,package):
            raise m.Problem("Paquete dañado")
        if key!="stable":
            m.space(key)
        nonce=secrets.token_hex(20)
        state.update(trial=nonce,attempts=1)
        m.atomic(m.STATE,state)
        runtime=m.ROOT/key/"state"
        runtime.mkdir(mode=0o700,exist_ok=True)
        (runtime/"browser.pid").unlink(missing_ok=True)
        env=dict(os.environ,REYTV_SLOT=str(m.path(key,package["sha"])),REYTV_CHANNEL=key,
                 REYTV_CHANNEL_STATE=str(runtime),REYTV_BOOT=nonce,REYTV_MANAGER=str(m.BASE),
                 REYTV_PROFILE=str(m.profile(key)),REYTV_VERSION=package["version"],
                 PYTHONDONTWRITEBYTECODE="1")
        return key,package,env


def healthy(env):
    try:
        if json.loads((m.ROOT/"heartbeat").read_text())!=env["REYTV_BOOT"]:
            return False
        pid=int((Path(env["REYTV_CHANNEL_STATE"])/"browser.pid").read_text())
        if pid<=1:
            return False
        os.kill(pid,0)
        return True
    except (ValueError,OSError):
        return False


def confirm(key,package,env):
    with m.lock():
        state=m.load()
        if state.get("trial")!=env["REYTV_BOOT"]:
            raise m.Problem("Arranque cancelado")
        old=state["good"].get(key)
        if old!=package:
            if old:
                state["previous"][key]=old
            state["installed"][key]=package
            state["good"][key]=package
        state.pop("trial")
        state.update(attempts=0,active=key)
        if len(state.get("log",[])) and state["log"][0].endswith("Inicio correcto · "+package["version"]):
            m.atomic(m.STATE,state)
        else:
            m.record(state,"Inicio correcto · "+package["version"])


def stop(child):
    if child.poll() is None:
        child.terminate()
        try:
            child.wait(timeout=13)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait()


def session(timeout=45):
    key,package,env=begin()
    script=Path(env["REYTV_SLOT"])/"linux/reytv-tv-session"
    child=subprocess.Popen(["/bin/bash",script],env=env)
    try:
        until=time.monotonic()+timeout
        while time.monotonic()<until and child.poll() is None:
            if healthy(env):
                time.sleep(.55)
                if child.poll() is None and healthy(env):
                    confirm(key,package,env)
                    # No se vigila el DOM durante la reproducción.
                    return child.wait()
            time.sleep(.2)
        if child.poll()==42:
            return 42
        raise m.Problem("La interfaz no confirmó el inicio")
    finally:
        stop(child)


def main():
    if os.getuid()==0:
        sys.exit(1)
    if sys.argv[1:]==["--rescue"]:
        recover("Recuperación manual")
        subprocess.run(["xmessage","-center","Estable seleccionada. Reinicia el equipo."])
        return
    def ending(*_):
        raise SystemExit()
    for sig in (signal.SIGTERM,signal.SIGHUP,signal.SIGINT):
        signal.signal(sig,ending)
    fallback=False
    while True:
        try:
            code=session()
            if code==42:
                recover("Mantenimiento")
                os.environ.update(XDG_CURRENT_DESKTOP="LXQt",XDG_SESSION_DESKTOP="lxqt",DESKTOP_SESSION="lxqt")
                os.execlp("startlxqt","startlxqt")
            if m.load().get("next"):
                fallback=False
                continue
            raise m.Problem("Sesión interrumpida")
        except Exception as error:
            if fallback:
                break
            try:
                recover(str(error) if isinstance(error,m.Problem) else "Error de inicio")
            except Exception:
                break
            fallback=True
    os.execl(LEGACY,LEGACY)


if __name__=="__main__":
    main()
