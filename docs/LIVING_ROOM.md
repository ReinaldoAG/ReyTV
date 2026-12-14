# ReyTV 1.0 · Living Room Edition

## Auditoría previa · 5fead62

El modo TV instalado arranca desde SDDM en X11 con Openbox. El servidor HTTP en loopback sirve un HTML autónomo y delega acciones en Python. Chrome en kiosco comparte el origen local estable, el perfil y las preferencias existentes. F8 reinicia el navegador y Ctrl+Alt+Esc entra a LXQt. El teclado externo y la barra son ventanas X11 sin foco. La ISO live y la sesión de escritorio usan otro lanzador. Conservar esas rutas y el rescate por consola.

Prioridades de implementación y verificación

1. Mantener la cuadrícula paginada, los ocho servicios, búsqueda, favoritos, URLs y teclados. Reemplazar adornos repetidos, corregir pérdida de foco al volver y medir navegación en 720p y 1080p.
2. Aislar la adaptación a sitios externos en MV3 opcional. Evitar inspección de campos, automatización de cuentas y modificaciones del reproductor.
3. Reutilizar Ajustes y autenticación del servidor. Añadir salida de audio y acceso global. Mostrar identidad desde X11 sin tocar GRUB, initramfs ni firmware. Mantener salida técnica aunque falle Chrome.
4. Reducir consultas X11 duplicadas, evitar tareas de red en reposo y medir. El diagnóstico VA-API ya existe. Validar reproducción en hardware antes de cambiar parámetros.
5. El actualizador anterior reemplaza cinco archivos en serie, descarta el respaldo anterior prematuramente y valida solo el primer script con bash -n. Probar corrupción, concurrencia, fallo intermedio y reversión. El instalador TV busca una frase ausente y exige versión 0.x. Las pruebas antiguas de actualización usan solo HTML, versiones 0.2 y una fuente de prueba ignorada. Aislarlas del HOME real y de GitHub.
6. Mantener permisos de sesión, origen y token. La clave Wi-Fi anterior aparece en argv. Evitar exponerla. No habilitar almacenamiento básico automáticamente.

## Interfaz y uso

![Inicio real en Chromium a 1280 × 720](inicio-720.jpg)

La corona integra el símbolo de reproducción. La página usa solamente CSS, SVG y tipografías del sistema. El menú conserva el origen, los identificadores de servicio y las claves de almacenamiento. Recuerda el último servicio abierto si está en la página inicial. La alerta de desconexión depende del estado de red que informa el navegador. No comprueba la disponibilidad de cada plataforma.

| Control | Función |
| --- | --- |
| Flechas y Enter | Selección. F2 alterna favorito. La barra / abre la búsqueda. |
| Esc o Atrás | Retrocede dentro del menú. En sitios externos se puede usar Alt + izquierda o el icono de la esquina. |
| Esquina superior derecha | Atrás, Inicio, teclado y Ajustes en la sesión 1.0. La barra aparece al acercar el puntero. |
| F8 y F9 | La sesión cierra el grupo del navegador y lo vuelve a abrir en Inicio o Ajustes. Se interrumpe la reproducción. Hay hasta ocho segundos para el cierre limpio. |
| Sistema y ayuda | Márgenes para televisores con recorte, tamaño visible de la interfaz, controles de puntero y energía. No cambia el modo HDMI. |
| Ctrl + Alt + M / Ctrl + Alt + Esc | Terminal / escritorio técnico. Se mantiene el rescate por consola con reytv-tv-disable. |

El inicio gráfico empieza en la sesión X11, detrás de Chrome, con salida automática a los 12 segundos. Requiere python3-tk. Las pantallas de firmware y Debian previas a X11 permanecen iguales. La interfaz con efectos ligeros sigue siendo la predeterminada. La salida de sonido se elige entre los dispositivos devueltos por pactl. Algunas aplicaciones pueden requerir volver a abrir la reproducción. Energía solo se ofrece en la sesión TV con systemd. Se pide confirmación y se respeta la decisión de la sesión y de polkit. No hay sudo web.

## ReyTV Experience

La extensión es opcional. Chrome oficial retiró la [carga por bandera desde Chrome 137](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/1-g8EFx2BBY/m/S0ET5wPjCAAJ). Para pruebas en un perfil separado, abrir chrome://extensions, habilitar modo desarrollador y elegir Cargar descomprimida sobre la carpeta experience de esta rama. En una instalación actualizada con el nuevo motor la copia está en ~/.local/share/reytv/experience salvo que se configure XDG_DATA_HOME. Tras cambiar los archivos hay que recargar la extensión y las páginas. Una distribución pública por la tienda requerirá una publicación independiente.

F6 activa la navegación al encontrar una tarjeta visible. Enter conserva la acción propia del enlace. Esc, F6, un clic o un cambio de foco salen del modo. Cada entrada de content_scripts en manifest.json corresponde a un sitio y se puede quitar y recargar por separado. También se puede retirar el acceso al dominio en Chrome. Sin extensión se conservan la barra, la navegación normal del sitio y los atajos de la sesión. La extensión no pide permisos de cookies, almacenamiento ni acceso al servidor local. Las rutas de catálogo y los selectores son deliberadamente limitados. Si no hay coincidencias no se interceptan las flechas. No hay cambios en reproductores, pagos, autenticación o DRM. No se emula un televisor ni se cambia el agente de usuario.

## Actualizaciones y recuperación

La rama de desarrollo no cambia el canal de dispositivos. Los instaladores gráficos siguen apuntando a main. No usarlos para probar esta rama. Para revisar solo el diseño, abrir index.html?tv=1 en un servidor de pruebas local. Para probar el backend, usar una cuenta aislada de Debian y los scripts de tests. No usar el perfil personal.

Después de una publicación autorizada, el actualizador 0.5.1 puede recibir el menú y los cuatro scripts. Las nuevas garantías del actualizador y el envío de experience empiezan al ejecutar el motor 1.0. El instalador gráfico permite completar esa transición con una descarga forzada. Actualizar la sesión del sistema una vez requiere autenticación desde LXQt. El instalador ofrece las dependencias opcionales por separado. La actualización cotidiana de usuario no toca la sesión del sistema.

El motor comprueba los objetos de Git, compara los blobs extraídos con el commit, valida sintaxis, importa módulos y prueba /api/status en otro puerto local. Esto verifica integridad y disponibilidad básica. La confianza en el origen sigue dependiendo de GitHub, HTTPS y los permisos de main. No existe firma independiente de versión. El proceso comparte un bloqueo entre temporizador, instalación y reversión. Se guarda una generación local con sumas SHA-256 y modos de archivos. Mientras exista pending, el próximo inicio de la sesión 1.0 o el actualizador intenta recuperar la copia. Si el disco está lleno, puede ser necesario liberar espacio en LXQt antes de reintentar. El perfil y los favoritos quedan fuera del paquete.

Para revertir el conjunto de usuario, usar Ajustes → Actualizaciones → Volver a la versión anterior. Si no abre, ejecutar ~/.local/bin/reytv-rollback desde el escritorio técnico. La revisión revertida se omite hasta que se publique otra. Para recuperar exclusivamente el lanzador de sistema actualizado por el instalador gráfico, verificar la copia tv-session.before-100 en el directorio de estado de ReyTV, revisar su contenido y sintaxis con bash -n y restaurarla con autorización de administrador en /usr/local/bin/reytv-tv-session. La copia no existe si nunca se sustituyó el lanzador. La reversión de usuario no desinstala paquetes de Debian ni modifica el inicio de sesión.

## Medición reproducible

Ejecutar python3 tests/benchmark.py 5fead62 con Playwright y Chromium instalados y el commit base disponible. Cada muestra despacha 120 flechas horizontales alternadas entre dos tarjetas y comprueba el foco tras cada evento. Se alternan las versiones en seis rondas por resolución y se descarta el calentamiento. Mediana de 30 muestras en Chromium Headless Shell 156.0.8078.79 en el entorno de desarrollo.

| Resolución | 0.5.1 | Living Room |
| --- | ---: | ---: |
| 1280 × 720 | 18,75 ms | 7,65 ms |
| 1920 × 1080 | 16,90 ms | 5,30 ms |

La ruta horizontal entre tarjetas contiguas evita medir todos los elementos y agrupa la actualización del subtítulo por fotograma. La prueba mide despacho JavaScript, sin composición ni tiempo físico del mando. La barra pasó de dos consultas de puntero por ciclo activo a una y de 20 a 10 ciclos nominales por segundo en reposo. No se midió el ahorro de CPU del CN60. El HTML creció de 83 371 a 94 321 bytes. No hay fuentes remotas ni procesos nuevos permanentes. El registro de sesión rota a partir de 1 MiB al iniciar.

## Validación pendiente en equipo real

- Cronometrar cinco arranques en frío por versión, desde encendido hasta foco utilizable. Anotar mediana y peor caso, tiempo de apertura, vuelta a Inicio, F9 y cortes de imagen HDMI.
- Probar red nueva y guardada, pérdida y recuperación de Internet, audio HDMI y Bluetooth, dispositivos con PIN, apagado y reinicio con autorización local. Confirmar que nmcli acepta la clave mediante entrada estándar.
- Comprobar las cuentas tras tres reinicios limpios y un cierre inesperado, sin registrar credenciales. Verificar Netflix, YouTube, Prime Video y las variantes regionales con Chrome oficial y cuentas propias. La cookie de prueba de Chromium no demuestra persistencia de esas cuentas.
- Registrar CPU, RAM, espacio y fotogramas perdidos en reposo y durante diez minutos del mismo contenido. Contrastar vainfo, chrome://gpu y chrome://media-internals. El soporte VA-API anunciado no demuestra decodificación activa. No se fuerzan H.264, VA-API ni ZRAM. Evaluar ZRAM solo si hay presión de memoria y repetir medición de CPU.
- Ensayar reversión en una instalación de prueba, corte de energía y rescate por LXQt antes de autorizar la distribución. La comprobación estructural de la ISO no sustituye compilarla y arrancarla.

## Pruebas de la rama

| Entorno | Comprobaciones |
| --- | --- |
| Python y Git temporales | 16 pruebas de operaciones nativas, autorización, diagnóstico y paquete completo. Error intermedio de escritura, recuperación de diario simulado, negativa ante copia alterada, actualización HTTP y omisión de revisión revertida. |
| Chromium sin pantalla | Menú, teclado, paginación, foco, búsqueda, formularios y ajustes en 1280 × 720, 1366 × 768 y 1920 × 1080. Pruebas adicionales en 720p y 1080p con acciones de energía y salidas de audio simuladas. |
| Chromium con MV3 | Carga de la extensión en un perfil temporal y navegación por páginas de prueba interceptadas localmente para los tres servicios, incluyendo exclusión de campo de contraseña y ruta de acceso. |
| X11 virtual | Openbox y Chromium para la barra de navegación, teclado externo, retorno, desplazamiento y cookie sintética de perfil. |
| Instalación | Sintaxis de scripts, estructura de ISO e instalación de escritorio bajo HOME temporal. No se ejecutaron operaciones de administración en el dispositivo. |

La prueba de sesión usa una ventana de xmessage para simular el proceso del navegador y registra las URL iniciales. Las pruebas de la barra y del perfil usan Chromium real. Los ensayos están en tests y el flujo reproducible de GitHub Actions está en .github/workflows/native-settings-tests.yml.

[Validación de la revisión 2e7b5a7 en GitHub Actions](https://github.com/ReinaldoAG/ReyTV/actions/runs/49314128907). La sesión virtual registró Inicio → Ajustes → Inicio. En esta ejecución el primer envío mediante xdotool no produjo el cambio y la prueba usó XTest directamente para enviar el código físico de F9. Comprobar el teclado real y los mandos en el CN60. La tecla se gestiona en la capa nativa de la barra, con F8 y el rescate independientes en Openbox.
