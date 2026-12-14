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
