"""Mediana del despacho de 120 flechas, sin medir composición ni latencia física."""
from pathlib import Path
import statistics
import subprocess
import sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
base = sys.argv[1] if len(sys.argv)>1 else "5fead62"
sources = [subprocess.check_output(["git","show",base+":index.html"],cwd=root).decode(),
           (root/"index.html").read_text()]
with sync_playwright() as p:
    browser = p.chromium.launch()
    print("Chromium",browser.version)
    for width in (1280,1920):
        samples = [[],[]]
        page = browser.new_page(viewport={"width":width,"height":width*9//16})
        for iteration in range(6):
            for i in ([0,1] if iteration%2==0 else [1,0]):
                page.route("**/*",lambda route:route.fulfill(body=sources[i],content_type="text/html; charset=utf-8"))
                page.goto("http://127.0.0.1:18763/index.html?tv=1")
                page.wait_for_selector(".app-card:focus")
                for repeat in range(6):
                    timing = page.evaluate("""()=>{
                      const start=performance.now(), first=document.activeElement;
                      for(let i=0;i<120;i++){
                        document.dispatchEvent(new KeyboardEvent('keydown',{key:i%2?'ArrowLeft':'ArrowRight'}));
                        if((document.activeElement===first)!==Boolean(i%2))throw Error('foco');
                      }
                      return performance.now()-start;
                    }""")
                    if repeat:
                        samples[i].append(timing)
                    page.wait_for_timeout(25)
                page.unroute("**/*")
        page.close()
        print(width, [round(statistics.median(values),2) for values in samples], "ms")
    browser.close()
