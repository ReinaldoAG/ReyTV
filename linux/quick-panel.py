"""F9: ventana temporal independiente del navegador y del servidor HTTP."""
import importlib.util
import os
import ctypes as C
from pathlib import Path
import tkinter as tk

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
