"""Prueba integral sin red: instalar paquete, revertir HTML y servicios."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]

class FullUpdateTest(unittest.TestCase):
    def test_launcher_and_bootstrap_present(self):
        desktop = (ROOT / "Instalar-ReyTV.desktop").read_text()
        launcher = (ROOT / "linux/reytv-gui-setup.sh").read_text()
        self.assertIn("Type=Application", desktop)
        self.assertIn("Terminal=true", desktop)
        self.assertIn("reytv-gui-setup.sh", desktop)
        self.assertIn('linux/reytv-update', launcher)
        self.assertIn("sudo -v", launcher)  # Solo para el lanzador del sistema, con contraseña.
        self.assertNotIn("sudo ", (ROOT / "linux/reytv-update").read_text())

    def test_install_rollback_user_space_only(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            home = root / "home"
            home.mkdir()
            app = home / ".local/share/reytv"
            bindir = home / ".local/bin"
            state = home / ".local/state/reytv"
            for path in (app, bindir, state):
                path.mkdir(parents=True)
            oldhtml = "<title>ReyTV antiguo</title>\n" + "a" * 4000 + "</html>"
            (app / "index.html").write_text(oldhtml)
            (bindir / "reytv-server.py").write_text("print('anterior')\n")
            (state / "current.sha").write_text("b" * 40 + "\n")
            source = root / "source"
            (source / "linux").mkdir(parents=True)
            for name in ("reytv-server.py", "reytv-native.py", "reytv-update", "reytv-rollback"):
                shutil.copyfile(ROOT / "linux" / name, source / "linux" / name)
            shutil.copyfile(ROOT / "index.html", source / "index.html")
            shutil.copytree(ROOT / "experience", source / "experience")
            def git(*args):
                subprocess.run(["git","-C",source,*args],check=True,capture_output=True)
            git("init","-b","main")
            git("add",".")
            git("-c","user.name=Test","-c","user.email=test@example.org","commit","-m","fixture")
            env = os.environ.copy()
            env.update({
                "HOME": str(home),
                "XDG_DATA_HOME": str(home / ".local/share"),
                "XDG_STATE_HOME": str(home / ".local/state"),
                "XDG_CACHE_HOME": str(home / ".cache"),
                "GIT_CONFIG_GLOBAL": str(home / ".gitconfig"),
            })
            subprocess.run(["git","config","--global",f"url.{source}.insteadOf",
                            "https://github.com/ReinaldoAG/ReyTV.git"],env=env,check=True)
            # Obstáculo en destino tras reemplazar HTML y servicios.
            (app/"experience").write_text("conservar")
            failure = subprocess.run(["bash",ROOT/"linux/reytv-update"],env=env,capture_output=True)
            self.assertNotEqual(failure.returncode,0)
            self.assertEqual((app/"index.html").read_text(),oldhtml)
            self.assertEqual((bindir/"reytv-server.py").read_text(),"print('anterior')\n")
            (app/"experience").unlink()
            update = subprocess.run(["bash", str(ROOT / "linux/reytv-update"), "--force"],
                                    env=env, text=True, capture_output=True, timeout=25)
            self.assertEqual(update.returncode, 0, update.stderr + update.stdout)
            self.assertIn("1.0.0", (app / "index.html").read_text())
            self.assertIn("restart_requested", (bindir / "reytv-server.py").read_text())
            self.assertEqual((state / "previous-bundle/index.html").read_text(), oldhtml)
            self.assertFalse((home / ".config/reytv/chrome-profile").exists())
            self.assertTrue((app/"experience/manifest.json").exists())
            # Un corte tras copiar el diario se recupera en el siguiente inicio.
            shutil.copytree(state/"previous-bundle",state/"pending")
            subprocess.run(["bash",state/"pending/recover","--recover"],env=env,check=True)
            self.assertEqual((app/"index.html").read_text(),oldhtml)
            subprocess.run(["bash",ROOT/"linux/reytv-update","--force"],env=env,check=True)
            backup = state/"previous-bundle/index.html"
            backup.write_text("corrupto")
            self.assertNotEqual(subprocess.run(["bash",bindir/"reytv-rollback"],env=env,capture_output=True).returncode,0)
            self.assertIn("1.0.0",(app/"index.html").read_text())
            backup.write_text(oldhtml)
            undo = subprocess.run(["bash", str(bindir / "reytv-rollback")], env=env,
                                  text=True, capture_output=True, timeout=15)
            self.assertEqual(undo.returncode, 0, undo.stderr + undo.stdout)
            self.assertEqual((app / "index.html").read_text(), oldhtml)
            self.assertEqual((bindir / "reytv-server.py").read_text(), "print('anterior')\n")
            self.assertTrue((state / "blocked.sha").is_file())

if __name__ == "__main__":
    unittest.main()
