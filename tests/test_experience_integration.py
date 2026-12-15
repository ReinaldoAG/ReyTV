"""Regresión de la ruta física de Experience y metadatos del panel F7."""
import ast
import json
import os
from pathlib import Path
import subprocess
import tempfile
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
source=(ROOT/"linux/reytv-tv-session").read_text()
block=source.split("# Copia física permanente:",1)[1].split('[ -s "$APP/index.html" ]',1)[0]
block=block[block.index('if [['):]
tree=ast.parse((ROOT/"linux/quick-panel.py").read_text())
node=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=="_installed_extensions")
namespace=dict(os=os,Path=Path,json=json)
exec(compile(ast.Module(body=[node],type_ignores=[]),"<panel>","exec"),namespace)
with tempfile.TemporaryDirectory() as tmp:
    beta=Path(tmp)/"beta"
    profile=Path(tmp)/"profile"
    (profile/"Default").mkdir(parents=True)
    for revision,version in (("old","1.0.3"),("new","1.0.4")):
        app=beta/revision
        (app/"experience").mkdir(parents=True)
        for name in ("catalog.js","netflix.js","prime.js","youtube.js"):
            (app/"experience"/name).write_text(revision)
        (app/"experience/manifest.json").write_text(json.dumps({"name":"ReyTV Experience","version":version}))
        subprocess.run(["bash","-ec",block],env=dict(os.environ,APP=str(app),REYTV_CHANNEL="beta"),check=True)
        physical=beta/"experience-local"
        assert physical.is_dir() and not physical.is_symlink()
        assert (physical/"catalog.js").read_text()==revision
        assert json.loads((physical/"manifest.json").read_text())["version"]==version
    # Chrome puede almacenar el path y los datos de estado en archivos distintos.
    (profile/"Default/Preferences").write_text(json.dumps({"extensions":{"settings":{"abc":{"path":str(physical)}}}}))
    (profile/"Default/Secure Preferences").write_text(json.dumps({"extensions":{"settings":{"abc":{"state":1}}}}))
    with patch.dict(os.environ,{"REYTV_PROFILE":str(profile),"REYTV_SLOT":str(app)}):
        assert ("ReyTV Experience","1.0.4","Activa") in namespace["_installed_extensions"]()
        (profile/"Default/Preferences").unlink()
        assert ("ReyTV Experience (paquete)","1.0.4","Registro no detectado") in namespace["_installed_extensions"]()
    # No actualizar una instalación ajena ni hacerlo en Estable.
    (physical/".reytv-managed").unlink()
    (physical/"catalog.js").write_text("usuario")
    subprocess.run(["bash","-ec",block],env=dict(os.environ,APP=str(app),REYTV_CHANNEL="beta"),check=True)
    assert (physical/"catalog.js").read_text()=="usuario"
    (physical/".reytv-managed").touch()
    subprocess.run(["bash","-ec",block],env=dict(os.environ,APP=str(app),REYTV_CHANNEL="stable"),check=True)
    assert (physical/"catalog.js").read_text()=="usuario"
print("Ruta física y panel de Experience OK")
