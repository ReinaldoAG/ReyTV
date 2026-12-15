"""Integración con Git real, HTTP local, supervisor y Chromium de Playwright.
No utiliza /usr/local ni perfiles existentes. El binario del kiosco se simula
con sleep y el navegador controlado se conecta a la URL generada por la sesión.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH",str(Path.home()/".cache/ms-playwright"))
HERE=Path(__file__).resolve().parents[1]
BETA=Path(os.environ.get("BETA_SOURCE", HERE.parent/"ReyTV"))
sys.path.insert(0,str(HERE/"channels"))
import manager as m
import install
import supervisor as sup


def git(repo,*args):
    return subprocess.check_output(["git","-C",repo,"-c","user.name=Tests","-c","user.email=tests@example.org",*args],text=True).strip()


def wait(predicate,timeout=15):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        try:
            result=predicate()
            if result:
                return result
        except (ValueError,OSError,KeyError):
            pass
        time.sleep(.1)
    raise AssertionError("Tiempo agotado")


class Channels(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home=h=Path(self.tmp.name)
        self.repo=r=h/"source"
        r.mkdir()
        self.bin=h/"bin"
        self.bin.mkdir()
        root=h/".local/share/reytv-channels"
        env={"HOME":str(h),"XDG_DATA_HOME":str(h/".local/share"),"XDG_CONFIG_HOME":str(h/".config"),
             "XDG_STATE_HOME":str(h/".local/state"),"GIT_CONFIG_GLOBAL":str(h/".gitconfig"),
             "PATH":str(self.bin)+":"+os.environ["PATH"],"GIT_CONFIG_NOSYSTEM":"1"}
        for ctx in (patch.dict(os.environ,env),patch.multiple(m,HOME=h,ROOT=root,STATE=root/"state.json",
                        CONFIG=h/".config/reytv",CHECKS={},PROGRESS="")):
            ctx.start()
            self.addCleanup(ctx.stop)
        git(r,"init","-q","-b","main")
        git(r,"config","--global",f"url.{r}.insteadOf",m.REPO)
        for folder in ("channels","linux"):
            shutil.copytree(HERE/folder,r/folder,ignore=shutil.ignore_patterns("__pycache__"))
        for file in ("channel.json","index.html"):
            shutil.copy(HERE/file,r/file)
        self.initial=self.commit()
        git(r,"switch","-q","-c",m.REFS["beta"])
        for file in m.COMMON+m.EXTRA["beta"]:
            (r/file).parent.mkdir(exist_ok=True)
            shutil.copy(BETA/file,r/file)
        self.beta=self.commit()
        git(r,"switch","-q","main")

    def commit(self):
        git(self.repo,"add",".")
        git(self.repo,"commit","-qm","fixture")
        return git(self.repo,"rev-parse","HEAD")

    def init(self):
        install.install_user(self.repo,self.initial)
        self.assertTrue((m.ROOT/"hub/channels.js").is_file())
        self.assertTrue((self.home/".local/share/applications/reytv-rescue.desktop").exists())

    def download(self,key="beta"):
        m.operate("check",key)
        m.operate("install",key)

    def boot(self):
        key,pkg,env=sup.begin()
        self.assertFalse(sup.healthy(env))
        sup.confirm(key,pkg,env)
        return key

    def test_clean_and_migration(self):
        legacy=self.home/".local/share/reytv"
        legacy.mkdir(parents=True)
        (legacy/"index.html").write_text("0.5.1")
        original=m.profile("stable")
        original.mkdir(parents=True)
        (original/"Cookies").write_text("sentinel")
        self.init()
        self.init()
        self.assertEqual(self.boot(),"stable")
        self.download()
        self.assertEqual((original/"Cookies").read_text(),"sentinel")
        self.assertEqual((legacy/"index.html").read_text(),"0.5.1")
        self.assertNotEqual(m.profile("beta"),original)
        self.assertFalse(m.profile("beta").exists())

    def test_independent_updates_and_recovery(self):
        self.init()
        self.download()
        factory=m.load()["factory"]
        git(self.repo,"switch","-q",m.REFS["beta"])
        for n in range(3):
            (self.repo/"index.html").write_text((self.repo/"index.html").read_text()+f"<!--{n}-->")
            self.commit()
            self.download()
            m.operate("activate","beta")
            self.assertEqual(self.boot(),"beta")
            self.assertEqual(m.load()["good"]["stable"],factory)
            self.assertTrue(m.valid("stable",factory))
        old=m.load()["previous"]["beta"]
        m.operate("rollback","beta")
        self.boot()
        self.assertEqual(m.load()["good"]["beta"],old)
        git(self.repo,"switch","-q","main")
        (self.repo/"index.html").write_text((self.repo/"index.html").read_text()+"<!--new-->")
        new=self.commit()
        self.download("stable")
        self.assertEqual(m.load()["active"],"beta")
        m.operate("activate","stable")
        self.boot()
        self.assertEqual(m.load()["good"]["stable"]["sha"],new)
        self.assertTrue(m.valid("beta",old))
        m.operate("activate","beta")
        sup.begin()
        self.assertRaises(m.Problem,sup.begin)
        sup.recover("Corte simulado")
        self.assertEqual(self.boot(),"stable")
        sup.recover("Manual")
        self.assertEqual(m.load()["active"],"stable")

    def test_interruption_lock_tampering_and_space(self):
        self.init()
        before=m.STATE.read_bytes()
        with m.lock():
            self.assertRaises(m.Problem,m.operate,"check","beta")
        self.assertRaises(m.Problem,m.operate,"check","../unknown")
        with patch.object(shutil,"disk_usage",return_value=type("Disk",(),{"free":1})):
            self.assertRaises(m.Problem,m.operate,"check","beta")
        m.operate("check","beta")
        with patch.object(Path,"rename",side_effect=OSError("interrupted")):
            self.assertRaises(OSError,m.operate,"install","beta")
        self.assertEqual(m.STATE.read_bytes(),before)
        m.operate("install","beta")
        (m.path("beta",self.beta)/"index.html").write_text("corrupt")
        self.assertRaises(m.Problem,m.operate,"activate","beta")
        self.assertEqual(self.boot(),"stable")
        m.STATE.write_text("{")
        sup.recover("Estado dañado")
        self.assertEqual(self.boot(),"stable")

    def test_changed_remote(self):
        self.init()
        m.operate("check","beta")
        git(self.repo,"switch","-q",m.REFS["beta"])
        (self.repo/"channel.json").write_text('{"protocol":2}')
        self.commit()
        self.assertRaises(m.Problem,m.operate,"install","beta")
        self.assertRaises(m.Problem,m.operate,"check","beta")

    def command(self,name,script):
        item=self.bin/name
        item.write_text("#!/bin/bash\n"+script+"\n")
        item.chmod(0o755)

    def running(self):
        self.init()
        for name in ("openbox","unclutter"):
            self.command(name,"exec sleep 300")
        for name in ("xsetroot","xset","dbus-update-activation-environment"):
            self.command(name,"exit 0")
        self.command("google-chrome-stable",'echo "${!#}" >> "$HOME/urls"; exec sleep 300')
        proc=subprocess.Popen([sys.executable,"-c",
            'import sys;sys.path.insert(0,sys.argv[1]);import supervisor as s;s.session.__defaults__=(12,);s.main()',
            str(m.ROOT/"hub")],env=dict(os.environ,DISPLAY=""))
        def close():
            proc.terminate()
            proc.wait(timeout=20)
        self.addCleanup(close)
        return proc

    def url(self,n):
        def latest():
            urls=(self.home/"urls").read_text().splitlines()
            return urls[n-1] if len(urls)>=n else None
        return wait(latest,22)

    def test_hung_interface_falls_back(self):
        self.running()
        self.url(1)
        # El proceso de navegador y el servidor están vivos. Falta renderizado.
        self.assertTrue(json.load(urlopen("http://127.0.0.1:18763/api/status"))["ready"])
        self.assertIn("boot=",self.url(2))
        self.assertNotEqual(self.url(1),self.url(2))
        self.assertIn("Estable",m.load()["log"][0])

    def test_dispatcher_and_legacy_rescue(self):
        # La misma transacción del instalador, redirigida a un directorio temporal.
        system=self.home/"system"
        system.mkdir()
        launcher=system/"reytv-tv-session"
        saved=system/"reytv-tv-session.before-channels"
        legacy='#!/bin/bash\necho "legacy $*"\n'
        launcher.write_text(legacy)
        launcher.chmod(0o755)
        command=install.INSTALL.replace("/usr/local/bin",str(system))
        for run in range(2):
            subprocess.run(["/bin/sh","-c",command],check=True)
            self.assertEqual(saved.read_text(),legacy)
        self.assertEqual(subprocess.check_output([launcher,"--home"],text=True).strip(),"legacy --home")
        self.assertEqual(subprocess.check_output([launcher],text=True).strip(),"legacy")
        hub=m.ROOT/"hub"
        hub.mkdir(parents=True)
        m.STATE.write_text("{}")
        (hub/"supervisor.py").write_text("print('managed')")
        self.assertEqual(subprocess.check_output([launcher],text=True).strip(),"managed")
        (hub/"supervisor.py").write_text("raise SystemExit(1)")
        self.assertEqual(subprocess.check_output([launcher],text=True).strip(),"legacy")

    def test_original_051_updater(self):
        # Usar el código exacto del actualizador instalado antes de esta rama.
        app=self.home/".local/share/reytv"
        bin_dir=self.home/".local/bin"
        for directory in (app,bin_dir):
            directory.mkdir(parents=True)
        for name in ("index.html","linux/reytv-update","linux/reytv-rollback",
                     "linux/reytv-native.py","linux/reytv-server.py"):
            dest=app/name if name=="index.html" else bin_dir/Path(name).name
            dest.write_bytes(subprocess.check_output(["git","-C",HERE,"show","5fead62:"+name]))
        old=(app/"index.html").read_bytes()
        self.assertIn(b"0.5.1",old)
        subprocess.run(["bash",bin_dir/"reytv-update"],check=True)
        self.assertIn(b"0.5.2",(app/"index.html").read_bytes())
        self.assertEqual((self.home/".local/state/reytv/previous-bundle/index.html").read_bytes(),old)
        self.assertEqual((self.home/".local/state/reytv/current.sha").read_text().strip(),self.initial)
        subprocess.run([sys.executable,bin_dir/"reytv-server.py","--help"],check=True,stdout=subprocess.PIPE)
        entry=(self.home/".local/share/applications/reytv-channels.desktop").read_text()
        self.assertIn("--integrate",entry)
        self.init()
        self.download()
        self.assertEqual((app/"index.html").read_bytes(),(HERE/"index.html").read_bytes())
        self.assertEqual((self.home/".local/state/reytv/previous-bundle/index.html").read_bytes(),old)

    def test_beta_backend_failure(self):
        self.init()
        git(self.repo,"switch","-q",m.REFS["beta"])
        (self.repo/"linux/reytv-server.py").write_text("raise SystemExit(3)\n")
        self.commit()
        self.download()
        m.operate("activate","beta")
        self.running()
        url=self.url(1)
        self.assertTrue(url.endswith(m.load()["trial"]))
        self.assertEqual(m.load()["active"],"stable")
        self.assertIn("Estable",m.load()["log"][0])
        self.assertIn("0.5.2",json.load(urlopen("http://127.0.0.1:18763/api/status"))["version"])

    def test_forbidden_inputs(self):
        from urllib.request import Request
        from urllib.error import HTTPError
        self.running()
        self.url(1)
        base="http://127.0.0.1:18763"
        token=json.load(urlopen(base+"/api/status"))["token"]
        for endpoint,origin,secret,data,expected in [
            ("/api/update",base,token,{},409),
            ("/api/rollback",base,token,{},409),
            ("/api/channels",base,"wrong",{"action":"check","channel":"beta"},403),
            ("/api/channels","https://example.org",token,{"action":"install","channel":"beta"},403),
            ("/api/channels",base,token,{"action":"install","channel":"beta","url":"not-allowed"},400),
            ("/api/channels",base,token,{"action":"activate","channel":"../../test"},400)]:
            with self.assertRaises(HTTPError) as exc:
                urlopen(Request(base+endpoint,data=json.dumps(data).encode(),
                           headers={"Origin":origin,"X-ReyTV-Token":secret}),timeout=5)
            self.assertEqual(exc.exception.code,expected)

    def ui(self,width):
        self.running()
        with sync_playwright() as p:
            for n,key in [(1,"stable"),(2,"beta"),(3,"stable")]:
                url=self.url(n)
                ctx=p.chromium.launch_persistent_context(str(m.profile(key)),headless=True,
                      viewport={"width":width,"height":width*9//16})
                try:
                    page=ctx.pages[0]
                    page.set_default_timeout(5500)
                    page.on("pageerror",lambda err: print("JS:",err,flush=True))
                    page.goto(url)
                    wait(lambda:m.load().get("active")==key and not m.load().get("trial"),6)
                    if n==1:
                        page.keyboard.press("F2")
                        page.evaluate("localStorage.setItem('reytv-pointer-scroll','off')")
                    if n==2:
                        self.assertIsNone(page.evaluate("localStorage.getItem('reytv-pointer-scroll')"))
                    if n==3:
                        self.assertEqual(page.evaluate("localStorage.getItem('reytv-pointer-scroll')"),"off")
                        self.assertEqual(page.locator('[data-app-id=youtube]').get_attribute("aria-pressed"),"false")
                        break
                    page.click('[data-page=ajustes]')
                    page.click('[data-settings-category=updates]')
                    page.locator('[data-channel=beta]').wait_for()
                    if os.getenv("CAPTURE"):
                        page.screenshot(path=f'/tmp/channels-{width}-{key}.jpg',quality=88)
                    self.assertTrue(page.evaluate("document.documentElement.scrollWidth<=innerWidth"))
                    if n==1:
                        page.click('[data-channel=beta]')
                        page.click('#channel-check')
                        page.get_by_text("Instalar 1.0",exact=False).click()
                        page.keyboard.press("Escape")
                        self.assertFalse(page.locator("dialog").is_visible())
                        page.click("#channel-main")
                        page.keyboard.press("ArrowRight")
                        page.keyboard.press("Enter")
                        page.get_by_text("Activar Beta",exact=True).click()
                    else:
                        page.click("#channel-return")
                    page.click("dialog button:last-child")
                    wait(lambda:m.load().get("next") or m.load().get("trial"),4)
                finally:
                    ctx.close()

    def test_720(self):
        self.ui(1280)

    def test_1080(self):
        self.ui(1920)


if __name__=="__main__":
    unittest.main(verbosity=2)
