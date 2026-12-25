# Pagos guardados, pantallas del lienzo, videos y hoja de Google — diseño

Fecha: 2026-12-22. Amplía `2026-12-21-app-web-design.md` (sigue valiendo todo lo que este documento no cambia: estilo aprobado, roles, Supabase, modo demo).

## De dónde sale

- F aprobó pasar a la app las pantallas 9, 12, 13, 14 y 16 del lienzo de diseño (artifact YFLjCrsMnV83BCWEjfkfQe). Copias locales para trabajar: `.superpowers/lienzo/*.html` (Dueno = 9, Camara = 12, Rutinas = 13, Progreso = 14, SubirVideo = 16, Pagos = 15, Hoja = 17).
- F pidió (palabras suyas): "todo lo que se registra como pagos me gustaria que vaya a un google sheets para que el cliente pueda ver cada vez que quiera en un sheet lo de sus pagos de sus clientes y tambien lo pueda ver en la app". "El cliente" aquí es el dueño del gym (cliente de F).
- F preguntó si los videos deben ser GIF o video.

## Objetivos

1. **Cada pago queda guardado.** Tabla `pagos`: gimnasio, cliente, monto (la mensualidad del gym en ese momento), fecha (hoy en Lima), vencimiento antes y después, anulado. "Deshacer" no borra: marca anulado y devuelve el vencimiento anterior. Solo se puede anular el último pago no anulado de ese cliente.
2. **Dueño, lista de quién pagó (pantalla 9).** Encabezado "Te deben S/ X" (X = vencidos × mensualidad), fecha de hoy, enlace "Ver pagos", tres botones de grupo con su número (Vencidos rojo, Vencen esta semana amarillo con letra oscura, Al día verde), buscador por nombre que ignora tildes y mayúsculas, filas con estado y botón "Pagó hoy" / "Deshacer". Un cliente con pago no anulado de hoy muestra "Pagó hoy S/ 70" en verde y el botón "Deshacer" (sin límite de segundos). Barra fija abajo "Nuevo cliente".
3. **Dueño, historial de pagos (pantalla 15).** "Cobraste S/ X", "N pagos en <mes>", selector de mes (mes actual y anteriores con pagos), lista nombre + fecha + monto. Los anulados no suman ni salen. Botón "Abrir en Google Sheets" solo si el gym tiene hoja.
4. **Cliente, cámara del QR (pantalla 12).** "Apunta al QR de la puerta", "Se marca solo, no tienes que tocar nada.", y debajo "¿No lo lee? Escribe el código que está debajo del QR" con campo y botón "Entrar". El cartel del QR del dueño muestra ese código en grande bajo el QR. Los códigos nuevos son cortos y fáciles de escribir.
5. **Cliente, rutinas (pantalla 13) y progreso (pantalla 14)** como en el lienzo: filtros por objetivo, la rutina propia destacada en azul con sus días (L M X J V S D), aviso de rutinas ocultas por falta de equipo; progreso con selector de ejercicio, "Tu mejor peso en X", subida desde el primer registro, gráfico de línea con puntos tocables, "Últimas veces".
6. **Super admin, subir video (pantalla 16).** Elegir ejercicio; "Quién lo ve": todos los gyms o un gym concreto (el de ese gym tiene prioridad sobre el común para sus clientes). Grabar o elegir archivo desde el navegador, subir a Supabase Storage. Estado "Este ejercicio no tiene video" / "Video publicado", "Ver como cliente".
7. **Videos como GIF pero en MP4.** Respuesta a F: video corto (10 a 20 s, sin sonido) que se reproduce solo, en bucle, silenciado y sin controles; pesa mucho menos que un GIF y se ve mejor. Límite 50 MB por archivo (plan gratis de Supabase).
8. **Copia en Google Sheets (pantalla 17).** Una hoja por gym. La app manda y la hoja es copia de solo lectura para el dueño. Columnas: Fecha, Cliente, Monto (S/), Vence, Estado (Pagado / Anulado; un anulado deja Vence vacío). Sin celulares. Una Edge Function de Supabase escribe con una cuenta de servicio de Google cuya clave vive solo en los secretos de Supabase. Si Google falla, el pago queda guardado y se reintenta con el siguiente pago.

## No objetivos

- Editar pagos desde la hoja. Cobro en línea. Montos distintos por cliente. Que el cliente final vea su historial de pagos.
- Probar contra Google o Supabase reales en esta entrega (depende de las cuentas de F).

## Seguridad

- `pagos`: el dueño lee solo los de su gym; nadie escribe directo (solo funciones definer). Tablas nuevas repiten el patrón revoke/grant del esquema.
- Storage `videos`: lectura pública, escritura solo super admin.
- Clave de Google y secreto del webhook: solo en secretos de Supabase. Nunca en la app, el repo ni el `.env` de la app.
