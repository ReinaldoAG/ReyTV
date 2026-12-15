"""Ejecutar con HOME temporal y el manager.py vigente de Estable en PYTHONPATH."""
import json
import os
from pathlib import Path
import tempfile
import manager

with tempfile.TemporaryDirectory() as tmp:
    repo = Path(tmp)
    manager.ROOT = repo / "slots"
    manager.ROOT.mkdir()
    if os.getenv("GITHUB_REF_NAME") != manager.REFS["beta"]:
        # En la rama de desarrollo se verifica el mismo paquete sin publicarlo.
        manager.REPO = str(Path.cwd())
        manager.REFS = dict(manager.REFS, beta=manager.git(".", "branch", "--show-current").decode().strip())
    sha = manager.fetch(repo, "beta")
    info = manager.inspect(repo, "beta", sha)
    assert sha == os.getenv("GITHUB_SHA", sha) and info["version"] == json.loads(Path("channel.json").read_text())["version"], info
    revision = manager.fetch(repo, "beta", info["sha"])
    package = manager.stage(repo, "beta", revision)
    assert manager.valid("beta", package)
    manifest = manager.path("beta", revision) / "experience/manifest.json"
    assert manifest.read_bytes() == Path("experience/manifest.json").read_bytes()
    print("Consulta, descarga e integridad OK", manager.REFS["beta"], info, len(package["hashes"]))
