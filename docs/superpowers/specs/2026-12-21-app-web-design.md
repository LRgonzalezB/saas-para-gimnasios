# Diseño: web app para gimnasios (Expo para web) — primera versión

## Intención
F alquila (SaaS) una web app a dueños de gimnasios de barrio en Perú. El gym piloto tiene ~100 clientes que
pagan S/ 70 al mes, lleva todo en un cuaderno y no tiene entrenadores. La app reemplaza el cuaderno de
pagos (lo que el dueño paga) y hace de "entrenador" cuando el dueño no está (lo que el cliente usa).
F tiene nociones de HTML/JS: el código debe ser legible, comentado en español y con una guía.

## Objetivos (v1)
- **Cliente:** ver si su mensualidad está activa, días que le quedan y fecha de pago; escanear el QR de la
  entrada (registra asistencia, máx. 1 al día, solo con mensualidad activa) y ver verde/rojo; su
  entrenamiento de hoy; catálogo de rutinas filtrado por objetivo y por el equipo del gym; detalle de
  ejercicio con video (o marcador si aún no hay video) y pasos; registrar peso × repeticiones; ver progreso.
- **Dueño:** lista de clientes agrupada en Vencidos / Vencen en ≤7 días / Al día, con contadores y monto
  adeudado (vencidos × mensualidad); buscador; "Pagó hoy" con deshacer; alta de cliente (nombre + celular)
  que genera un código de invitación para mandar por WhatsApp; ver/compartir el QR de su gym para imprimirlo.
- **Super admin (F):** lista de gimnasios con estado (pagado / debe / suspendido), cobrado y pendiente del
  mes; crear gym (nombre, mensualidad del gym, cuota SaaS, celular del dueño → código de invitación);
  marcar pagado; suspender/reactivar; marcar el equipo del gym (barra, mancuernas, máquinas, pesas rusas).
- **Gym suspendido:** dueño y clientes ven una pantalla de "servicio suspendido" en lugar de la app.
- **Modo demo:** botón en el inicio de sesión que abre la app con datos de ejemplo en memoria y permite
  elegir rol, para enseñarla sin cuentas ni servidor.

## No-objetivos (v1)
Ranking/tops, asistente IA, cobros en línea, verificación por ubicación del QR, notificaciones push,
edición del catálogo desde la app (F lo carga en el panel de Supabase), multi-idioma, app nativa en tiendas.

## Anti-objetivos
- Que un dueño vea datos de otro gym, o un cliente los de otro cliente.
- Que el cliente pueda marcarse pagado o sumarse asistencias sin el QR.
- Fechas que cambian según la zona horaria del servidor (un pago "de hoy" debe ser hoy en Perú).

## Restricciones
- Expo SDK 58, TypeScript, expo-router. **Destino: web** (se abre en el navegador del celular y del computador), exportada como sitio estático (`npx expo export --platform web`). Diseño pensado primero para pantallas de celular (360–430 px) y que se vea bien hasta 1200 px. El mismo código podría compilarse luego como app nativa, pero no es objetivo de v1.
- Escaneo del QR con la cámara del navegador (expo-camera en web, requiere HTTPS) y, siempre, la alternativa de escribir el código.
- Publicación: GitHub Pages en el repo de F (con `experiments.baseUrl`) o cualquier hosting estático.
- Español de Perú (es-PE), montos "S/ 70". Fechas de calendario sin hora (YYYY-MM-DD), calculadas en
  la zona del teléfono; el servidor usa `America/Lima` para "hoy".
- Mensualidad = 30 días. Pago con mensualidad vencida: nuevo vencimiento = hoy + 30. Pago con días
  restantes: vencimiento actual + 30.
- Sin correo obligatorio: el usuario entra con celular + contraseña.
- Estilo visual aprobado por F el 2026-12-21 (pantallas: https://claude.ai/artifact/YFLjCrsMnV83BCWEjfkfQe): marca #1F3FD6, ok #12793C, mal #C8201A, aviso #FFC21A con texto oscuro, fondo #FFFFFF, panel #EEF1F6, tinta #10131C, suave #525B70, linea #D3D9E5; Barlow Condensed (títulos/números) y Barlow (texto), mínimo 14 px; botones 56 px radio 10, tarjetas radio 16. Bienvenida: "Hoy toca entrenar".

## Enfoques considerados
1. **Expo + Supabase (elegido).** Supabase da base de datos Postgres, autenticación, reglas por fila (RLS)
   para separar gyms y almacenamiento para videos; plan gratis suficiente para el piloto. Un solo código
   para cliente, dueño y admin con navegación por rol.
2. Expo + servidor propio (Node + base de datos): más control, pero F tendría que mantener un servidor.
3. Expo + Firebase: similar a Supabase, pero sus reglas de seguridad y consultas son más difíciles de leer
   para F que SQL, y el modelo de datos (clientes, pagos, gyms) es relacional.

## Cómo (decisiones de Claude; F las puede corregir)
- **Capa de datos:** interfaz `Repositorio` con dos implementaciones: `RepositorioMemoria` (modo demo y
  pruebas) y `RepositorioSupabase`. Las pantallas solo conocen la interfaz.
- **Identidad sin correo:** Supabase Auth con correo sintético `<celular>@usuarios.gymapp.local` y
  contraseña (confirmación por correo desactivada). El celular se normaliza a 9 dígitos peruanos.
- **Invitaciones:** el dueño (o F) crea una invitación con celular y rol; se genera un código de 6
  caracteres. El invitado instala la app, pulsa "Tengo un código", escribe código, celular y contraseña; la
  función `canjear_invitacion` lo vincula a su gym y rol. El mensaje de WhatsApp se arma con `wa.me`.
- **QR de entrada:** contiene `gymapp:entrada:<codigo_qr_del_gym>`. La función `registrar_entrada` verifica
  gym, mensualidad y una entrada por día (America/Lima) y devuelve el estado.
- **Super admin:** rol `superadmin` en `perfiles`, asignado a mano por F en Supabase (documentado).
- **Catálogo:** tablas globales `ejercicios` y `rutinas` (con días y ejercicios) que F llena; el video es
  una URL de Supabase Storage o vacío.
- **Pruebas:** lógica pura con Jest; pantallas con React Native Testing Library sobre `RepositorioMemoria`;
  el SQL (tablas, RLS, funciones) probado con PGlite y un esquema `auth` simulado.

## Lo que queda al constructor
Estructura interna de componentes, estilos concretos, mensajes de error exactos no fijados aquí.
