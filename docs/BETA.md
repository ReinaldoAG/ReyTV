# Living Room · paquete Beta

Derivación de 2aa76f3. El gestor de Estable admite esta rama mediante el contrato 1 de channel.json. La referencia de integración es integration/living-room-beta. No se debe ejecutar el instalador histórico de Living Room sobre Estable. El gestor extrae solo los archivos autorizados, verifica la revisión y proporciona las rutas del perfil, del estado y del menú. Las rutas HTTP del actualizador antiguo quedan cerradas en sesiones gestionadas.

F9 y el cuarto icono de la esquina abren un panel X11 temporal sobre Chrome. Flechas izquierda y derecha ajustan el volumen, arriba y abajo cambian el foco, Enter confirma y Esc cierra. La pantalla muestra el tamaño de X11. No se reinicia Chrome. F8 mantiene la salida al menú completo, que sí interrumpe la reproducción. Cada plataforma puede pausar el vídeo cuando pierde foco.

ReyTV Experience se entrega sin activar y conserva el manifiesto y los adaptadores de la edición original. No hay acceso desde la extensión a la API del gestor, ni copia de cookies. En Chrome oficial, la activación opcional de una extensión descomprimida requiere autorización manual en el perfil de Beta. Una actualización del paquete no equivale a la recarga de una extensión ya cargada. El gestor y los controles X11 funcionan sin ella. Para quitarla, usar el administrador de extensiones del mismo perfil.

La [guía del gestor](https://github.com/ReinaldoAG/ReyTV/blob/integration/channels-0.5.2/docs/CHANNELS.md) describe la instalación y la recuperación. La documentación Living Room de la rama base describe el funcionamiento previo a esta adaptación.


## Beta 1.0.0-beta.2 · Mando Sony y navegación web

Basado en [el informe de pruebas reales del mando](https://github.com/ReinaldoAG/ReyTV/blob/main/docs/INFORME_PRUEBAS_MANDO_2026-12-15.md): el Sony CECH-ZRC1U ya fue reconocido como entrada Linux y KEY_RIGHT pudo mover la selección en ReyTV. Lo pendiente no es volver a emparejarlo de forma predeterminada, sino facilitar la gestión Bluetooth y la navegación en plataformas.

- En **Ajustes → Bluetooth**, cada dispositivo muestra Conectado, Emparejado, Vínculo autenticado y De confianza por separado. Conectar funciona aun sin emparejar. Confiar o quitar confianza son independientes de emparejar. Olvidar requiere confirmar. Bluetooth y BlueZ siguen determinando permisos; algunas solicitudes PIN/HID todavía requieren autorización externa.
- **No** se establece ni modifica `ClassicBondedOnly` automáticamente. La modificación aplicada manualmente durante el diagnóstico debilita una protección global y solo fue aceptada para ese equipo; no se distribuye. Su uso, seguridad y reconexión tras varios reinicios siguen pendientes de verificación física.
- **Ajustes → Sistema y ayuda → Probar mando** muestra la tecla y código de cada pulsación que llegue a Chrome. No recopila códigos de hardware de /dev/input ni lee contraseñas. Es posible que las teclas capturadas por X11 (como F8) no aparezcan aquí. Esc sale de la prueba.
- **ReyTV Experience 1.0.1** admite navegación automática por flechas en selectores de perfiles, catálogos, menús y búsqueda compatibles de Netflix. Enter pulsa la opción enfocada y Esc sale del modo. La navegación no se activa al escribir en campos de texto, contraseñas, diálogos no compatibles ni durante la reproducción de vídeo. Se mantiene F6 opcional; en YouTube y Prime Video continúa siendo manual. Los selectores son aproximados y todavía no se probaron en Netflix real.
- Para que funcione en Netflix hace falta **activar una sola vez** la extensión opcional en Chrome oficial. Por los cambios de Chrome 137, el flag `--load-extension` no funciona en Google Chrome oficial. No se carga ni autoriza silenciosamente.

### Activación gráfica de ReyTV Experience en Beta

1. En Beta, pulsa **Ctrl + Alt + Esc** para ir al escritorio LXQt de mantenimiento. La sesión Beta cierra su Chrome antes de abrir el escritorio.
2. En el menú de aplicaciones de LXQt, abre **Configurar ReyTV Experience (Beta)**. El acceso abre `chrome://extensions/` utilizando únicamente el perfil Chrome de Beta.
3. Activa **Modo de desarrollador** y pulsa **Cargar descomprimida**.
4. Selecciona `~/.local/share/reytv-channels/beta/experience` (en el selector de archivos, muestra los directorios ocultos con Ctrl+H si hace falta).
5. Comprueba que aparece **ReyTV Experience** y que tiene habilitado el acceso a Netflix, YouTube y Prime Video. Cierra Chrome de mantenimiento y reinicia ReyTV.
6. Entra a Netflix y prueba perfiles y catálogo con las flechas. Si la página no responde, entra en Probar mando para comprobar los códigos recibidos. La extensión solo funciona si aparece activada en **este** perfil.
7. Tras instalar una nueva Beta, Chrome puede necesitar que pulses **Recargar** en la tarjeta de la extensión dentro de `chrome://extensions/`. La carpeta `beta/experience` es un enlace estable al paquete Beta activo.

**Limitaciones verificadas:** las pruebas automáticas utilizan páginas simuladas. No comprueban el selector real de perfiles ni la reproducción DRM, botones PS3/Inicio, HDMI o reconexión Bluetooth de este mando. La configuración de Estable y su perfil Chrome no se alteran.

## Beta 1.0.0-beta.3 · Diagnóstico Netflix en catálogo real

Tras la prueba física del 15/12/2026, se confirmó que las flechas seguían desplazando la página de Netflix, sin navegar entre títulos. El recuadro celeste del perfil superior **parece** ser el foco nativo de Netflix, no el indicador blanco de ReyTV Experience. No se dispuso del DOM autenticado de la sesión; las pruebas anteriores solo simulaban tarjetas legacy.

ReyTV Experience 1.0.2 incluye una selección alternativa de controles para variantes del DOM que usan botones, roles, enlaces sin clases title-card, miniaturas y contenedores dinámicos. Al iniciar la navegación automática intenta dar preferencia a tarjetas visibles del catálogo frente a enlaces de la cabecera; excluye inputs, formularios, controles deshabilitados y reproductores. Conserva navegación manual por F6 en los otros sitios.

**Diagnóstico seguro en Netflix:** al pulsar F6, con la nueva versión de la extensión cargada, debe aparecer un aviso de ReyTV:
- **«ReyTV Experience activa · N controles detectados»**: el content script funciona y reconoce elementos; se puede probar con flechas y Enter.
- **«ReyTV Experience activa · No se detectaron tarjetas en esta pantalla»**: el content script funciona, pero el DOM visible no contiene candidatos utilizables.
- **No aparece aviso al pulsar F6**: puede que la extensión no se haya cargado en ese perfil/sitio o que esté fuera de la ruta admitida; comprobar el perfil Chrome Beta, los permisos de acceso a netflix.com, el estado de la extensión y recargar la pestaña.

El mismo perfil Beta conserva la extensión descomprimida; después de actualizar el paquete, Chrome podría necesitar que se pulse **Recargar** en `chrome://extensions/` y se vuelva a abrir la página de Netflix. Si el gestor de canales devuelve Estable tras salir a LXQt, volver a activar Beta antes de probar. No hay alteraciones de DRM, cuentas, Bluetooth ni perfil Estable.

**Criterio de aceptación pendiente:** comprobar en Netflix real que el primer botón en Netflix resalta una película, que izquierda/derecha se mueven entre títulos, arriba/abajo cambian filas y Enter selecciona la ficha. Las pruebas automáticas no equivalen a esta validación.

## Beta 1.0.0-beta.4 · Extensiones desde las aplicaciones

Se incorpora un botón **Extensiones** al panel flotante X11 de las aplicaciones externas (Netflix, YouTube y otros sitios). Al mover el mouse hasta la esquina superior derecha aparecen Atrás, Inicio, Teclado, Controles y el nuevo botón textual **Extensiones**. No se muestra en Inicio de ReyTV. También se puede abrir con **F7** usando el teclado físico, siempre que el modo TV Beta esté activo.

- El botón abre `chrome://extensions/` en Chrome con el **perfil Beta actual**. Chrome en modo kiosco puede abrir una ventana adicional. ReyTV no lee ni modifica datos privados de las extensiones; Netflix permanece abierto en su ventana original.
- **Atrás** en la barra flotante solicita a Openbox que reactive la ventana original de Netflix mediante el protocolo X11 EWMH. El botón **Extensiones** permite volver a la ventana del administrador. **Inicio** o **F8** siguen devolviendo al menú de ReyTV. La conmutación entre ventanas debe validarse todavía en Google Chrome oficial del Chromebox.
- Desde Chrome puedes comprobar si ReyTV Experience aparece activada, actualizarla con el icono recargar y abrir Detalles para revisar su acceso a Netflix. Ese control de permisos permanece en manos de Chrome.
- La barra usa F7 solo en la sesión de Beta. El canal Estable, su perfil y sus controles no se modifican. El atajo original F8 (Inicio) y F9 (Volumen) siguen igual.
- El panel sigue oculto salvo cuando el puntero está en la esquina; de ese modo no tapa permanentemente la página ni intercepta sus clics.

**Validación pendiente:** comportamiento en Google Chrome real del Chromebox CN60. El navegador Chromium de pruebas no reproduce todas las particularidades de la versión oficial ni confirma que ReyTV Experience funcione en Netflix. Si F7 o el botón no abren el administrador, la instalación existente de la Beta no debe verse afectada.
