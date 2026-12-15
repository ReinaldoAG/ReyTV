"""Pulsación XTest sobre el servidor virtual de la prueba."""
import ctypes as c
import sys

x = c.CDLL("libX11.so.6")
xt = c.CDLL("libXtst.so.6")
x.XOpenDisplay.restype = c.c_void_p
d = c.c_void_p(x.XOpenDisplay(None))
assert d
code = x.XKeysymToKeycode(d, x.XStringToKeysym(sys.argv[1].encode()))
assert code
for pressed in (1, 0):
    xt.XTestFakeKeyEvent(d, code, pressed, 0)
x.XSync(d, 0)
x.XCloseDisplay(d)
