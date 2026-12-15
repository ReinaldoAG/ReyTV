# ReyTV — Informe de pruebas reales del mando Sony y navegación TV
**Fecha:** 15 de diciembre de 2026. **Equipo:** Chromebox CN60 con Debian 13 y ReyTV. **Alcance:** documentación únicamente; no es una implementación.

## Resultado
Se consiguió conectar el mando multimedia Sony CECH-ZRC1U (BD Remote Control), recibir sus pulsaciones en Linux, navegar por el inicio de ReyTV y reconectarlo tras reiniciar el equipo. Netflix abre, pero la navegación direccional no funciona en el selector de perfiles ni en el catálogo web probado. Quedan pendientes mejoras del gestor Bluetooth y de navegación en plataformas externas.

## 1. Diagnóstico Bluetooth
- El mando entra en modo descubrimiento con START + ENTER. Su luz PS3 parpadea. Al intentar emparejarlo desde ReyTV, la luz se apaga y la interfaz muestra un error genérico de permisos/dispositivo. El usuario reportó un rechazo similar en Android.
- Se usó bluetoothctl: scan on, pair, info, trust y connect. El emparejamiento falló con ConnectionAttemptFailed. La conexión directa llegó a indicar Connected y ServicesResolved, pero inicialmente no había dispositivo de entrada en evtest. La autorización de confianza inicial no persistió.
- Los registros de journalctl permitieron identificar el rechazo de una conexión HID de un dispositivo sin vínculo autenticado (Rejected connection from !bonded device). El problema no era necesariamente la falta de privilegios de ReyTV ni un mando averiado.
- Se instaló evtest con sudo apt install evtest para diagnosticar eventos del kernel.

## 2. Solución comprobada en el equipo
1. Abrir /etc/bluetooth/input.conf con sudo nano -B /etc/bluetooth/input.conf (opción de copia de seguridad).
2. En la sección [General], quitar el comentario de ClassicBondedOnly y establecer ClassicBondedOnly=false.
3. Guardar y comprobar con grep ClassicBondedOnly /etc/bluetooth/input.conf.
4. Reiniciar únicamente el servicio con sudo systemctl restart bluetooth.
5. Redescubrir el mando con START + ENTER y conectar directamente, sin exigir pair. Autorizar el servicio HID cuando aparezca la solicitud del propio mando. Una solicitud inicial quedó obsoleta tras la desconexión; el intento siguiente conectó.
6. Ejecutar sudo evtest. Apareció BD Remote Control como dispositivo de entrada (event15 durante esa prueba; el número puede cambiar). Se observaron eventos KEY_RIGHT al pulsar y soltar. Las flechas también permitieron mover la selección entre iconos del escritorio.
7. Después del primer reinicio, no funcionó la reconexión y bluetoothctl info devolvió not available, pese al estado mostrado previamente en ReyTV.
8. Desde Blueman, buscar y conectar el mando, hacer clic derecho sobre él y pulsar Trust DESPUÉS de conectar. Apareció el indicador de confianza.
9. Tras un segundo reinicio, pulsar una flecha para despertar el mando; al pulsarla de nuevo unos segundos después, el usuario confirmó que podía navegar por el inicio de ReyTV. No necesitó reconectar manualmente en esa prueba.

### Seguridad
ClassicBondedOnly=false reduce una protección global de BlueZ frente a dispositivos de entrada Bluetooth clásico no autenticados; no es una excepción exclusiva para el mando Sony. El usuario aceptó el riesgo para esta prueba local. No convertir este ajuste en predeterminado ni activarlo silenciosamente en futuras instalaciones. Preferir emparejamiento autenticado cuando sea posible. Para revertir, restaurar ClassicBondedOnly=true o la copia de seguridad verificada y reiniciar Bluetooth; el mando podría dejar de funcionar. No se ha verificado una excepción segura por dispositivo ni la reconexión repetida tras múltiples arranques y reposos.

## 3. Mejoras pendientes del gestor Bluetooth
La revisión de linux/reytv-native.py en main confirmó que bluetooth_status() expone paired y connected, pero no trusted ni bonded. La búsqueda es limitada y los datos pueden quedarse obsoletos. bt_pair utiliza NoInputNoOutput y ejecuta trust y connect solo después de pair; si pair falla, no continúa. Existen acciones independientes de conectar y desconectar, pero falta un flujo gráfico completo para mandos heredados y autorizaciones.

Requisitos propuestos:
- Separar dispositivos recordados/autorizados de los recién encontrados. Mostrar estados conectado, emparejado, con vínculo, de confianza y desconocido por separado.
- Acciones independientes de emparejar, conectar, desconectar, confiar, dejar de confiar y olvidar. Permitir conexión directa cuando corresponda.
- Gestionar solicitudes BlueZ de PIN, confirmación y autorización de perfil mediante diálogos propios, con errores reales y sin aceptar automáticamente dispositivos desconocidos.
- Refrescar el estado mediante señales D-Bus o consultas fiables; diferenciar conexión Bluetooth de disponibilidad HID cuando sea viable.
- Preservar autorización y verificar reconexión después de apagar, reiniciar o suspender el equipo. No prometer reconexión para todos los dispositivos.
- Ofrecer compatibilidad heredada opcional, explicando el riesgo y con reversión, privilegios mínimos y autorización explícita.
- Mantener todas las operaciones cotidianas accesibles desde la interfaz TV con mando; no depender de Blueman o de terminal.

## 4. Navegación en Netflix y otras plataformas
El usuario comprobó que ni el selector de perfiles ni el catálogo de películas de Netflix responden a las cuatro flechas. El teclado físico y el mando presentan la misma limitación de la página web; no es un fallo del enlace Bluetooth. El catálogo tiene filas horizontales que pueden aprovecharse para navegación espacial.

Propuesta: capa de navegación direccional sobre la página original, sin reconstruir el servicio ni interferir con DRM, cuentas o reproducción.
- Selector visual claro y de alto contraste alrededor del elemento activo, por ejemplo un borde blanco.
- Izquierda/derecha: recorrer elementos de una fila; arriba/abajo: cambiar de fila o sección; desplazar automáticamente la página o carrusel al alcanzar un extremo.
- ENTER: activar el elemento seleccionado; Atrás: volver al nivel anterior; Inicio/PS3: volver a ReyTV según asignación configurable.
- Cubrir perfiles, barra de navegación, catálogo, búsqueda, detalles, diálogos, reproductor y teclado virtual. Mantener navegación normal cuando se escriba texto.
- Conservar foco al actualizar dinámicamente la página; no atrapar al usuario ni interceptar controles multimedia indebidamente.
- Extender el mecanismo a Prime Video, Disney+, YouTube y otras plataformas mediante adaptadores específicos y un motor común; no dar por probada su compatibilidad.
- La extensión ReyTV Experience (MV3) de Living Room 1.0 Beta ya existe y es opcional, según docs/BETA.md de integration/living-room-beta. Evaluar y ampliar esa base antes de duplicar trabajo. No se probó la extensión en Netflix real durante esta sesión.

## 5. Botones físicos y criterios de aceptación
Asignar y verificar las flechas, ENTER, Atrás, PS3/Inicio, reproducción, pausa y volumen. Registrar códigos reales con evtest; no asumir los códigos de botones que no se probaron. Proteger entradas de texto, atajos existentes y accesibilidad.
- Confirmado: KEY_RIGHT, navegación de escritorio e inicio de ReyTV, reconexión tras un reinicio con Trust posterior a conectar.
- Pendiente: ENTER y botones especiales en todos los contextos; persistencia en varios arranques en frío, suspensión y desconexiones; navegación de perfiles y catálogo Netflix; reproducción y DRM; pruebas físicas de otros servicios y de la Beta.
- Objetivo final: experiencia tipo Roku, desde encendido hasta selección y reproducción, sin ratón, teclado ni terminal en el uso diario.

## 6. Organización del desarrollo
Priorizar primero la mejora de Bluetooth y luego navegación direccional de aplicaciones externas. Probar en ramas independientes de desarrollo, mantener Estable recuperable y validar físicamente antes de distribuir. Este documento registra observaciones y propuestas; no modifica ejecutables, configuración distribuida, manifiestos ni versiones. El ajuste local aplicado en el Chromebox no se ha incorporado al repositorio. No se incluyen direcciones Bluetooth particulares ni contraseñas.
