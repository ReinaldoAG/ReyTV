"""F9: ventana temporal independiente del navegador y del servidor HTTP."""
import importlib.util
import os
import ctypes as C
from pathlib import Path
import tkinter as tk
import json
import sys


def _installed_extensions():
    """Solo consultar nombre, versión y estado de la lista local de Chrome."""
    profile=Path(os.environ.get("REYTV_PROFILE") or
                 (Path.home()/".config/reytv/chrome-profile"))
    settings={}
    for folder in (profile/"Default", profile):
        for filename in ("Preferences","Secure Preferences"):
            try:
                data=json.loads((folder/filename).read_text(encoding="utf-8"))
                values=data.get("extensions",{}).get("settings",{})
                if isinstance(values,dict):
                    for ext_id,entry in values.items():
                        if isinstance(entry,dict):
                            settings.setdefault(ext_id,{}).update(entry)
            except (OSError,ValueError,TypeError,AttributeError):
                continue
    result=[]
    for ext_id,details in settings.items():
        if not isinstance(details,dict) or not isinstance(ext_id,str):continue
        manifest=details.get("manifest")
        # Chrome puede guardar solo la ruta de una extensión descomprimida.
        # Leer manifiestos únicamente de los paquetes propios de ReyTV Beta.
        if not isinstance(manifest,dict) or not manifest.get("name"):
            try:
                raw=details.get("path")
                if not isinstance(raw,str):continue
                base=Path(os.environ.get("REYTV_SLOT") or
                          (Path.home()/".local/share/reytv-channels/beta")).resolve()
                if base.name!="beta":base=base.parent
                candidate=Path(raw).expanduser().resolve()
                if not candidate.is_relative_to(base) or candidate.name not in ("experience","experience-local"):continue
                source=candidate/"manifest.json"
                if not source.resolve().is_relative_to(base) or source.stat().st_size>131072:continue
                manifest=json.loads(source.read_text(encoding="utf-8"))
            except (OSError,ValueError,TypeError,AttributeError):
                continue
        if not isinstance(manifest,dict):continue
        name=manifest.get("name")
        version=manifest.get("version","")
        if not isinstance(name,str) or not name or name.startswith("__MSG_"):continue
        state=details.get("state")
        disabled=details.get("disable_reasons")
        status="Desactivada" if state==0 or disabled else "Activa" if state==1 else "Estado desconocido"
        result.append((name[:64],str(version)[:22],status))
    if not any(row[0]=="ReyTV Experience" for row in result):
        try:
            slot=Path(os.environ["REYTV_SLOT"])
            bundled=json.loads((slot/"experience/manifest.json").read_text(encoding="utf-8"))
            result.append(("ReyTV Experience (paquete)",str(bundled["version"]),"Registro no detectado"))
        except (KeyError,OSError,ValueError,TypeError):
            pass
    return sorted(result,key=lambda r:(not r[0].startswith("ReyTV Experience"),r[2]!="Activa",r[0].casefold()))[:100]


def _extensions_panel():
    """Ventana local, de solo lectura, con salida a Netflix mediante Escape."""
    parent=os.getppid()
    try:
        root=tk.Tk()
    except tk.TclError:
        return
    root.title("ReyTV extensions")
    root.overrideredirect(True)
    root.attributes("-topmost",True)
    sw,sh=root.winfo_screenwidth(),root.winfo_screenheight()
    width=min(sw-24,max(400,int(sw*.62)))
    height=min(sh-24,max(330,int(sh*.66)))
    root.geometry(f"{width}x{height}+{(sw-width)//2}+{(sh-height)//2}")
    bg,accent,ink="#102239","#86efdb","#f5f8ff"
    root.configure(bg=bg,padx=max(18,width//24),pady=max(12,height//25))
    title=tk.Label(root,text="ReyTV   /   Extensiones",font=("Sans",max(18,sh//35),"bold"),
                   fg=accent,bg=bg,anchor="w")
    title.pack(fill="x")
    tk.Label(root,text="Extensiones instaladas en el perfil Chrome de ReyTV Beta",
             font=("Sans",max(11,sh//59)),bg=bg,fg=ink,anchor="w").pack(fill="x",pady=(5,10))
    count=tk.Label(root,text="",font=("Sans",max(11,sh//60)),fg=accent,bg=bg,anchor="w")
    count.pack(fill="x",pady=(0,7))
    area=tk.Frame(root,bg=bg)
    area.pack(fill="both",expand=True)
    names=tk.Listbox(area,bd=0,highlightthickness=2,highlightcolor=accent,
                     bg="#1b314a",fg=ink,selectbackground="#286c78",
                     selectforeground="#ffffff",activestyle="none",
                     font=("Sans",max(11,sh//55)),exportselection=False)
    scrollbar=tk.Scrollbar(area,orient="vertical",command=names.yview)
    names.configure(yscrollcommand=scrollbar.set)
    names.pack(side="left",fill="both",expand=True)
    scrollbar.pack(side="right",fill="y")
    note=tk.Label(root,text="Solo lectura. Los permisos y la activación se gestionan en Chrome.",
                  bg=bg,fg="#a9bfd2",font=("Sans",max(10,sh//65)),anchor="w")
    note.pack(fill="x",pady=(10,6))
    controls=tk.Frame(root,bg=bg)
    controls.pack(fill="x")
    def refresh():
        rows=_installed_extensions()
        names.delete(0,tk.END)
        count.configure(text=f"{len(rows)} extensiones detectadas")
        if rows:
            for name,version,status in rows:
                names.insert(tk.END,f"{'●' if status=='Activa' else '○'}  {name}   ·   {version}   ·   {status}")
            names.selection_set(0)
        else:
            names.insert(tk.END,"No se detectaron extensiones en el perfil Beta.")
    def button(label,command):
        b=tk.Button(controls,text=label,command=command,bg="#234260",fg="white",
                    activebackground=accent,relief="flat",bd=0,padx=24,pady=10,
                    font=("Sans",max(12,sh//56),"bold"))
        b.pack(side="right",padx=(9,0))
        return b
    button("Cerrar",root.destroy)
    button("Actualizar lista",refresh)
    root.bind_all("<Escape>",lambda _:root.destroy())
    refresh()
    def check_parent():
        if os.getppid()!=parent:root.destroy()
        else:root.after(750,check_parent)
    root.after(750,check_parent)
    # Mantener el foco durante la consulta y devolverlo al Chrome de Netflix.
    root.update()
    x=C.CDLL("libX11.so.6")
    x.XOpenDisplay.restype=C.c_void_p
    display=C.c_void_p(x.XOpenDisplay(None))
    original,revert=C.c_ulong(),C.c_int()
    if display.value:
        x.XGetInputFocus(display,C.byref(original),C.byref(revert))
        x.XSetInputFocus(display,C.c_ulong(root.winfo_id()),2,0)
        x.XFlush(display)
    root.update()
    names.focus_force()
    root.mainloop()
    if display.value:
        if original.value>1:
            x.XSetInputFocus(display,original,2,0)
            x.XFlush(display)
        x.XCloseDisplay(display)


if "--extensions" in sys.argv:
    _extensions_panel()
    sys.exit(0)

path = Path(__file__).with_name("reytv-native.py")
spec = importlib.util.spec_from_file_location("audio", path)
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)
parent = os.getppid()
root = tk.Tk()


def check_parent():
    if parent == 1 or os.getppid() != parent:
        root.destroy()
    else:
        root.after(750, check_parent)


root.after(750, check_parent)
root.title("ReyTV · Controles rápidos")
root.overrideredirect(True)
root.attributes("-topmost", True)
w, h = root.winfo_screenwidth(), root.winfo_screenheight()
width = int(w*.32)
root.geometry(f"{width}x{int(h*.64)}+{int(w*.63)}+{int(h*.15)}")
bg, accent = "#102239", "#80efdb"
root.configure(bg=bg, padx=width//15, pady=h//25)
size = max(13, h//46)
buttons = []


def label(value, color="white"):
    item = tk.Label(root, text=value, font=("Sans", size, "bold"), bg=bg, fg=color)
    item.pack(fill="x", pady=h//90)
    return item


def refresh():
    global volume, muted
    try:
        info = native._run(["wpctl","get-volume","@DEFAULT_AUDIO_SINK@"], 2)
        volume = min(100, round(float(info.split()[1])*100))
        muted = "[MUTED]" in info
        level.config(text="Silenciado" if muted else f"Volumen   {volume}%")
        buttons[2].config(text="Activar sonido" if muted else "Silenciar")
    except (native.NativeError, ValueError, IndexError):
        level.config(text="Audio no disponible")
        for button in buttons[:3]:
            button.config(state="disabled")


def change(delta):
    try:
        if delta:
            native.act("sound_volume", {"percent":max(0,min(100,volume+delta))})
        else:
            native.act("sound_mute", {"muted":not muted})
        refresh()
    except native.NativeError:
        level.config(text="Revisa la salida de audio")


def move(delta):
    available = [b for b in buttons if b["state"] != "disabled"]
    current = root.focus_get()
    index = available.index(current) if current in available else 0
    available[(index+delta)%len(available)].focus_set()


label("ReyTV   /   Controles", accent)
level = label("Consultando audio…")
for name, action in [("− 5 %",lambda:change(-5)),("+ 5 %",lambda:change(5)),
                     ("Silenciar",lambda:change(0)),("Cerrar",root.destroy)]:
    item = tk.Button(root, text=name, command=action, relief="flat", bd=0, fg="white",
                     bg="#234260", activebackground=accent, font=("Sans",size), highlightthickness=0)
    item.pack(fill="both", expand=True, pady=h//130)
    item.bind("<FocusIn>",lambda e:e.widget.config(bg=accent,fg=bg))
    item.bind("<FocusOut>",lambda e:e.widget.config(bg="#234260",fg="white"))
    item.bind("<Return>",lambda e:e.widget.invoke())
    buttons.append(item)
label(f"{w} × {h}   ·   Beta", accent)
root.bind_all("<Escape>",lambda e:root.destroy())
root.bind("<Up>",lambda e:move(-1))
root.bind("<Down>",lambda e:move(1))
root.bind("<Left>",lambda e:buttons[0].invoke())
root.bind("<Right>",lambda e:buttons[1].invoke())
root.update()
root.lift()
refresh()
# Openbox no gestiona el foco de ventanas override_redirect. Restaurarlo
# explícitamente al cerrar para que el teclado vuelva al reproductor.
x = C.CDLL("libX11.so.6")
x.XOpenDisplay.restype = C.c_void_p
display = C.c_void_p(x.XOpenDisplay(None))
original, revert = C.c_ulong(), C.c_int()
x.XGetInputFocus(display, C.byref(original), C.byref(revert))
x.XSetInputFocus(display, C.c_ulong(root.winfo_id()), 2, 0)
x.XSync(display, 0)
buttons[-1].focus_force()
root.after(120, buttons[-1].focus_force)
root.mainloop()
if original.value > 1:
    x.XSetInputFocus(display, original, 2, 0)
x.XCloseDisplay(display)
