# ReyTV · Canales de actualización

## Auditoría previa

Base Estable 5fead62 y Living Room 2aa76f3. El lanzador de 0.5.1 inicia Openbox, servidor en 127.0.0.1:18763 y Chrome con perfil persistente. Su actualizador solo transfiere HTML, dos módulos y dos scripts. Reemplaza archivos en serie y el temporizador también usa main. Cambiar BRANCH en ese programa destruiría la separación. La copia anterior y reytv-tv-disable son rutas de rescate que conviene conservar.

Living Room añade un diario de recuperación, la extensión MV3, opciones de energía y audio, un inicio X11 opcional con Tk y la capa X11 de F9. Tanto el perfil como las rutas de usuario coinciden con Estable. F9 reinicia el navegador. Para aislarla se necesita una sesión parametrizada, gestión de paquetes común por fuera de los canales y confirmación desde la interfaz renderizada. Las dependencias adicionales son python3-tk y pulseaudio-utils. No se cambia el firmware ni el gestor de arranque.

## Guía de instalación para el Chromebox

**Estas ramas son de revisión.** Los pasos de instalación en el dispositivo solo estarán disponibles después de autorizar la integración de 0.5.2 en main y la referencia de Beta. Mientras main siga en 0.5.1, el dispositivo no encontrará esta actualización. No usar el instalador histórico de Living Room ni cambiar de rama manualmente.

1. En ReyTV 0.5.1 abre **Ajustes → Actualizaciones → Buscar actualizaciones → Actualizar ahora**. Comprueba que aparezca 0.5.2. Mantén el equipo encendido durante la operación.
2. Una sola vez, pulsa **Ctrl + Alt + Esc** para entrar a LXQt. Abre el menú de aplicaciones, busca **Integrar canales ReyTV** en Sistema y pulsa **Continuar**. Si el acceso no aparece, reinicia para que se registre el nuevo servidor y vuelve a abrir LXQt.
3. PolicyKit puede pedir la contraseña local de administrador para instalar el soporte gráfico y de audio que falte y para respaldar y sustituir el lanzador de TV. Puede haber dos autorizaciones. No escribas contraseñas en la web de ReyTV. Espera el mensaje de integración completada y reinicia desde LXQt.
4. Abre **Ajustes → Actualizaciones → Beta → Consultar Beta**. Comprueba la versión disponible y el espacio libre. Elige **Instalar 1.0.0-beta.1** y confirma. La sesión seguirá abierta.
5. Elige **Activar Beta → Confirmar**. Se cerrará el navegador y se iniciará la nueva sesión automáticamente. Podrás comprobar el indicador **En uso** en Actualizaciones. Tus cuentas se inician por separado en Beta.
6. Para volver, elige **Volver a ReyTV Estable → Confirmar**. La Beta queda instalada. Para probarla de nuevo basta con seleccionarla y activarla. No necesitas conexión para alternar entre paquetes ya instalados.
7. Para futuras actualizaciones, selecciona el canal, pulsa **Buscar actualización** y revisa la versión antes de descargarla. La activación es independiente. **Versión anterior** recupera la versión confirmada anterior de ese canal si existe.

![Estable a 720p](canales-estable.jpg)

![Beta a 720p](canales-beta.jpg)

### Si algo falla

- **Falta espacio.** Libera espacio personal y vuelve a consultar. No borres el perfil ni las carpetas de ReyTV. Se reservan 192 MiB y dos veces el tamaño de los archivos, más 384 MiB antes de crear un perfil experimental. Es un margen de trabajo, no un límite del crecimiento futuro de la caché.
- **Descarga fallida o revisión distinta.** Repite la consulta. El paquete en uso permanece intacto. Una revisión local corrupta no se sobreescribe en caliente. Espera otra revisión o usa mantenimiento.
- **Pantalla bloqueada.** Durante el arranque espera al rescate automático. Si se ha bloqueado una plataforma después de entrar, pulsa F8. El supervisor no interpreta la reproducción larga como un bloqueo.
- **Recurso manual independiente de la web.** Pulsa **Ctrl + Alt + Esc**, abre **Sistema → Volver a ReyTV Estable** y reinicia. Entrar a mantenimiento ya solicita Estable por seguridad. El acceso funciona aunque el HTML o el servidor Beta estén dañados. Requiere que LXQt y el gestor de usuario estén disponibles.
- **Rescate técnico extremo.** Si también está dañado el gestor, un técnico puede crear el archivo vacío `~/.local/share/reytv-channels/bypass` desde el administrador de archivos de LXQt y reiniciar. El despachador abrirá la ruta original. Si ni siquiera arranca X11, se conserva el rescate por consola con reytv-tv-disable. Restaurar el lanzador original desde la copia en /usr/local/bin requiere autorización de administrador.

## Arquitectura y archivos

| Componente | Responsabilidad |
| --- | --- |
| channel.json | Identidad del canal, versión y protocolo de integración. Se valida contra el canal solicitado y la revisión de Git. |
| channels/install.py | Migración y comprobación de los cinco archivos actuales, copia de fábrica, acceso de recuperación y transacción del despachador. |
| channels/manager.py | Referencias permitidas, espacio, Git, almacenamiento, historial y acciones de canal. |
| channels/supervisor.py | Elección al arrancar, prueba de salud, confirmación y recuperación. |
| channels/channels.js | Panel común inyectado por el servidor gestionado, teclado, confirmaciones, progreso por etapas y señal del navegador. |
| index.html y linux/reytv-server.py de ambas ramas | Enlace con el gestor, API de loopback y activación del panel dentro de Ajustes. Estable añade el acceso a la integración tras la actualización inicial. |
| linux/reytv-tv-session de ambas ramas | Rutas de paquete, estado y perfil recibidas del supervisor, cierre ordenado y regreso a mantenimiento. |
| linux/reytv-update y linux/reytv-gui-setup.sh de Estable | Detienen la vía antigua cuando la integración está habilitada. El temporizador existente ya no cambia la versión en uso. |
| linux/quick-panel.py de Beta | Panel temporal de volumen, silencio y dimensiones de pantalla. F9 no necesita reiniciar Chrome. El contenido puede pausarse si la plataforma pierde el foco. |
| tests/channels_flow.py, tests/test_full_updater.py y flujos de Actions | Migración, sesiones y regresiones. Beta añade pruebas del panel X11 y de Escape. |

### Directorios

La base de usuario es `~/.local/share/reytv-channels/`. Contiene hub con el gestor común, state.json con el catálogo, rescue.json con la referencia inicial, un bloqueo, el marcador de salud y los subdirectorios stable y beta. Cada canal usa un directorio por SHA completo y otro de estado. Se conserva el paquete en uso, la instalación pendiente, una versión anterior confirmada y la Estable de fábrica. El gestor limpia revisiones sin referencia al instalar, exclusivamente dentro del canal de destino.

Estable conserva el perfil `$XDG_CONFIG_HOME/reytv/chrome-profile` o `~/.config/reytv/chrome-profile`, el puerto 18763 y el origen de localStorage. Beta utiliza `~/.local/share/reytv-channels/beta/profile`. No se copian cookies, llaveros, favoritos ni preferencias entre perfiles. No se habilita almacenamiento básico nuevo. Se conserva la opción previa del propietario. Wi-Fi, Bluetooth y las salidas de sonido siguen perteneciendo al mismo usuario y sistema. Cambiarlos en Beta puede afectar a Estable.

La instalación antigua en ~/.local/bin y ~/.local/share/reytv sigue siendo la de rescate 0.5.2. El actualizador original de 0.5.1 respalda sus archivos previos en previous-bundle. El sistema de canales no utiliza ese directorio para Beta. El primer salto 0.5.1 → 0.5.2 conserva las limitaciones del actualizador anterior, incluido el riesgo de interrupción a mitad de la copia. Se verifican los cinco archivos antes de integrar.

### Ciclo de vida y seguridad

1. Solo se aceptan main para Estable e integration/living-room-beta para Beta, derivada de feat/living-room-1.0. La rama original carece de los puntos de integración. No hay selector de URL, comandos, directorios ni revisiones proporcionados por la web.
2. Se descarga una revisión superficial temporal de la rama exacta, con comprobación de objetos. Al instalar, su SHA debe seguir siendo el consultado. Se verifican el tipo y tamaño de archivos, los identificadores de blob, el manifiesto, la sintaxis de Python y Bash y el contrato básico MV3. Se guardan hashes SHA-256 locales y se vuelven a validar antes de activar. No hay firma externa. La confianza depende de los permisos del repositorio y del transporte de Git.
3. El bloqueo de archivo excluye operaciones simultáneas. Los paquetes se construyen en el mismo sistema de archivos y se renombran al terminar. El catálogo se persiste con archivo temporal, fsync y reemplazo atómico. Los restos de preparaciones interrumpidas se limpian en la siguiente operación. El historial guarda doce entradas y muestra las tres recientes.
4. Activar requiere una copia Estable comprobada y un destino íntegro. Se registra la intención antes de cerrar la sesión. El supervisor marca un intento antes de lanzar el script. La decisión definitiva espera un PID válido y una respuesta del navegador con identificador de arranque nuevo. El JavaScript comprueba tarjetas visibles, desplaza el foco, lo restaura y espera dos fotogramas. Se verifica una segunda vez tras 550 ms. La confirmación usa el mismo control de origen y token que las acciones locales.
5. Un intento previo sin confirmar, archivos dañados, salida prematura o 45 segundos sin respuesta provocan el regreso a Estable. Si el rescate tampoco inicia, se ejecuta el lanzador anterior. No se repite el intento indefinidamente. Después de confirmar, el supervisor espera al proceso sin consultar periódicamente el sitio externo. La barra conserva los controles de rescate.
6. El servidor sigue limitado a loopback. Las escrituras exigen Host, Origin, token y validación de campos. Las sesiones gestionadas bloquean la API de actualización antigua. No hay autorización administrativa por HTTP. El instalador usa PolicyKit desde LXQt, con paquetes predeterminados y una transacción fija sobre el lanzador que guarda `/usr/local/bin/reytv-tv-session.before-channels`. El despachador ejecuta el gestor sin privilegios. No cambia SDDM, GRUB, firmware, particiones ni sudoers.
7. El gestor común no se reemplaza con los paquetes. Un cambio incompatible del protocolo exige revisar la integración. Los canales comparten usuario Linux y no constituyen aislamiento frente a código malicioso. Las ramas experimentales deben mantenerse bajo control. No debe aprobarse una revisión desconocida. Los perfiles separados protegen contra errores ordinarios, no contra software hostil del mismo usuario.

### Añadir otro canal

Añadir una referencia fija a REFS, la lista cerrada de archivos a EXTRA y su nombre a names en channels.js. Incluir un channel.json con protocolo compatible y los mismos eventos del servidor, interfaz y sesión. Los canales distintos de stable reciben directorio y perfil propios. Revisar los requisitos específicos de dependencias y la política de espacio, añadir una tercera tarjeta adaptable y repetir el ciclo de activación y rescate. No cambiar la identidad de la copia de fábrica.

### Validación y límites

Para reproducir las pruebas en desarrollo, disponer de ambos árboles, el historial con 5fead62, Git, Python 3, python3-tk, pactl, Playwright y Chromium. Definir BETA_SOURCE con la ruta de la rama Beta y ejecutar `python3 tests/channels_flow.py` desde Estable. Usar los flujos de CI para Xvfb, Openbox, XTest y la extensión de Chromium. Los comandos son para desarrollo. La instalación normal se hace con los botones de la guía.

En el entorno de desarrollo los archivos gestionados ocupan 136 530 bytes por revisión Estable y 159 390 por Beta, sin perfiles, Git temporal, metadatos de disco ni sistema operativo. Mediana de cien verificaciones locales con caché caliente de 0,22 ms y 0,39 ms respectivamente. Son tiempos de comprobación de archivos, no del arranque. Solo se mantiene el supervisor adicional bloqueado a la espera de la sesión. El panel de volumen vive mientras está abierto.

Las pruebas de canales usan repositorios locales y un HOME temporal, scripts de sesión y HTTP reales, un proceso sustituto del kiosco y Chromium controlado en perfiles persistentes. El fallo de servidor Beta y la falta de confirmación del menú se provocan por separado. La transacción administrativa se redirige a una carpeta temporal sin privilegios. La prueba de X11 utiliza una ventana de reproducción simulada y, en otras pruebas, Chromium. No se conectan cuentas reales.

Antes de distribuir hay que verificar en el CN60 las autorizaciones de PolicyKit, disponibilidad de xmessage, red y paquetes, instalación desde el menú LXQt, tres arranques en frío, recuperación tras interrupción real, F8/F9, teclado virtual, HDMI, Bluetooth, Wi-Fi, CPU, RAM, espacio y persistencia de cuentas. Confirmar reproducción y DRM con Chrome oficial. La extensión MV3 es opcional y no se activa en silencio. Si se prueba manualmente, corresponde exclusivamente al perfil Beta. El nuevo gestor no requiere la extensión.

## Informe de revisión

- [Estable · cambios de código probados](https://github.com/ReinaldoAG/ReyTV/compare/5fead62a8997b1469d64867d84e82958ca5591fd...0241139291f29ad3588d1802fccfa6fd7a196a4a) y [ejecución de canales](https://github.com/ReinaldoAG/ReyTV/actions/runs/49452954755). Pasaron once pruebas de canales, catorce de regresión y el recorrido de Ajustes en Chromium. Se probó el menú a 1280 × 720 y 1920 × 1080.
- [Beta · cambios probados](https://github.com/ReinaldoAG/ReyTV/compare/2aa76f31de735fa773d733c36d5bd14378b708ab...5e1add9e8e3f2dca9984f49566be156c37d5e622) y [ejecución X11 y Chromium](https://github.com/ReinaldoAG/ReyTV/actions/runs/49452753429). Pasaron la prueba del panel sin reinicio del proceso, la sesión, el perfil, los controles externos, navegación y los adaptadores MV3 con páginas simuladas. X11 registró avisos BadWindow al consultar ventanas que se cerraban. Revisar foco y cierre con el mando físico.
- La integración se separó en dos ramas para que la adaptación de Living Room no sobreescriba el historial de ninguna base. El instalador original no distribuía módulos adicionales. Se resolvió registrando una entrada de LXQt desde el servidor 0.5.2 y comprobando la revisión del paquete antes de la integración. En CI se corrigió la ubicación de Chromium al cambiar HOME, se añadieron las dependencias de audio y se corrigió el foco X11 del panel.
- La prueba de migración ejecutó el actualizador de 5fead62 sobre archivos temporales, comprobó la copia de 0.5.1 e instaló el gestor en un entorno separado. Se verificaron descargas interrumpidas, revisiones incompatibles, almacenamiento bajo, bloqueo concurrente, datos de perfil, solicitudes rechazadas, corrupción local, recuperación de servicio Beta, interfaz sin confirmación, instalaciones repetidas y reversión. No se ejecutó el instalador con privilegios reales ni se modificó un dispositivo.
- La autorización para publicar debe fijar primero qué revisión de Beta distribuir y confirmar que su rama sigue siendo la revisada. La comprobación remota usa la punta de la referencia permitida y rechaza cambios entre consulta e instalación. La rama de revisión no es una etiqueta inmutable. El último commit documental de Estable agrega únicamente el informe, las capturas y el enlace del README.
