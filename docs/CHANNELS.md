# ReyTV · Canales de actualización

## Auditoría previa

Base Estable 5fead62 y Living Room 2aa76f3. El lanzador de 0.5.1 inicia Openbox, servidor en 127.0.0.1:18763 y Chrome con perfil persistente. Su actualizador solo transfiere HTML, dos módulos y dos scripts. Reemplaza archivos en serie y el temporizador también usa main. Cambiar BRANCH en ese programa destruiría la separación. La copia anterior y reytv-tv-disable son rutas de rescate que conviene conservar.

Living Room añade un diario de recuperación, la extensión MV3, opciones de energía y audio, un inicio X11 opcional con Tk y la capa X11 de F9. Tanto el perfil como las rutas de usuario coinciden con Estable. F9 reinicia el navegador. Para aislarla se necesita una sesión parametrizada, gestión de paquetes común por fuera de los canales y confirmación desde la interfaz renderizada. Las dependencias adicionales son python3-tk y pulseaudio-utils. No se cambia el firmware ni el gestor de arranque.
