# Pagos guardados, pantallas del lienzo, videos y hoja de Google — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Guardar cada pago, rehacer cuatro pantallas como en el lienzo aprobado, añadir el historial de pagos, la subida de videos del super admin y la copia de pagos en Google Sheets.

**Architecture:** Igual que la rama `app-web`: pantallas Expo (web) → interfaz `Repositorio` con dos versiones (`RepositorioMemoria` para demo/pruebas y `RepositorioSupabase`), que deben comportarse igual. El SQL nuevo va en una migración nueva y se prueba con PGlite. La hoja de Google la escribe una Edge Function (Deno) llamada por un Database Webhook; su lógica pura va en un módulo TypeScript probado con Jest.

**Tech Stack:** Expo SDK 58 web, expo-router, react-native-web, TypeScript estricto, Jest (jest-expo + @testing-library/react-native 14, render/fireEvent async), PGlite, Supabase (Postgres, Storage, Edge Functions), Google Sheets API v4.

**Spec:** `docs/superpowers/specs/2026-12-22-pagos-videos-hoja-design.md` (amplía `docs/superpowers/specs/2026-12-21-app-web-design.md`).

## Global Constraints

- Todo en la carpeta `app-web/` y `supabase/` de la rama `app-web`. Sin dependencias npm nuevas (todo lo necesario ya está: expo-video, react-native-svg, expo-camera, @supabase/supabase-js).
- Ejecuta comandos de Expo con `EXPO_OFFLINE=1` (api.expo.dev está bloqueado). Pruebas: `cd app-web && npx jest <ruta>`; tipos: `npx tsc --noEmit`.
- Código y textos en español, nombres claros y comentarios cortos que F (sabe un poco de HTML/JS) pueda seguir. Textos de pantalla exactamente como en el lienzo cuando el lienzo los da.
- Estilo aprobado, solo desde `src/tema.ts`: marca #1F3FD6, ok #12793C, mal #C8201A, aviso #FFC21A (siempre con letra oscura #10131C), fondo #FFFFFF, panel #EEF1F6, tinta #10131C, suave #525B70, linea #D3D9E5. Barlow Condensed 700/800 títulos y números; Barlow 400/500/600 texto; mínimo 14 px. Botones 56 px de alto, radio 10; tarjetas radio 16. Toques ≥ 44 px. Verde/amarillo/rojo solo para estado de pago (y mensajes ok/error).
- Las pantallas del lienzo están en `.superpowers/lienzo/<Nombre>.html` (Dueno, Camara, Rutinas, Progreso, SubirVideo, Pagos = historial). Son maquetas: su lógica de ejemplo y sus datos inventados NO se copian; se copian textos, orden y aspecto.
- `RepositorioMemoria` y SQL se comportan igual (mismos códigos de error de `ErrorApp`, mismo orden de chequeos). Toda tabla o función nueva repite el patrón de permisos del esquema: `revoke` de anon/authenticated/public y `grant` solo lo necesario; funciones `security definer` con `set search_path = public, pg_temp`.
- La migración nueva es `supabase/migrations/20261222000000_pagos_videos_hoja.sql`; no se edita `20261221000000_esquema.sql`. `supabase-tests/esquema.test.ts` carga ambas en orden.
- Fechas: "hoy" es la fecha de Lima (`hoy_lima()` en SQL, `hoyISO()` en la app). Dinero en soles, mostrado como "S/ 70" (miles con espacio: "S/ 6 580").
- Ningún secreto (clave de Google, secreto del webhook, service role) en la app, el repo ni `.env.example` de la app.
- Commits con la atribución de tu sesión. Nunca `git push`.

## Review Focus

- Doble toque en "Pagó hoy" o respuesta perdida: no debe crear dos pagos (bloqueo de una operación a la vez + volver a pedir la lista tras error, como hoy).
- "Deshacer" de un pago que ya no es el último del cliente (p. ej. otro dispositivo registró uno después): debe rechazarse con mensaje claro y no tocar el vencimiento.
- Cambio de mes: el historial de "diciembre" no debe incluir pagos de noviembre ni anulados; un gym sin pagos muestra "Todavía no hay pagos este mes".
- Código del QR escrito a mano con mayúsculas o espacios ("  FUERZA24 "): debe entrar igual.
- Video de más de 50 MB o que no es video: se rechaza antes de subir, con mensaje.

---

### Task 1: Tabla de pagos (SQL, memoria, Supabase)

**Files:**
- Create: `supabase/migrations/20261222000000_pagos_videos_hoja.sql`
- Modify: `app-web/supabase-tests/esquema.test.ts`, `app-web/src/dominio/tipos.ts`, `app-web/src/datos/repositorio.ts`, `app-web/src/datos/memoria.ts`, `app-web/src/datos/supabase.ts`, `app-web/src/datos/datosDemo.ts`, `app-web/src/pantallas/dueno/usePagos.ts` (solo para que compile con la firma nueva), sus pruebas.

**Interfaces:**
- Produces:
  - `interface Pago { id: string; clienteId: string; nombreCliente: string; monto: number; fecha: FechaISO; venceAntes: FechaISO; venceDespues: FechaISO; anulado: boolean }` en `tipos.ts`.
  - `registrarPago(clienteId: string): Promise<Pago>` (reemplaza la firma actual).
  - `anularPago(pagoId: string): Promise<void>` (reemplaza `deshacerPago`).
  - `pagos(desde: FechaISO, hasta: FechaISO): Promise<Pago[]>` — pagos del gym del dueño con `fecha` entre ambas (incluidas), anulados incluidos, el más nuevo primero.
  - SQL: tabla `pagos(id uuid pk default gen_random_uuid(), gimnasio_id uuid not null references gimnasios, cliente_id uuid not null references clientes, monto numeric not null, fecha date not null, vence_antes date not null, vence_despues date not null, anulado boolean not null default false, hoja_pendiente boolean not null default true, fila_hoja int, creado timestamptz not null default now())`. Funciones `registrar_pago(uuid) returns json` (reemplazada: inserta el pago y devuelve la fila como json con las claves del tipo `Pago` en snake_case), `anular_pago(uuid) returns void`, `pagos_entre(date, date)` returns table con `nombre_cliente`.
  - Se elimina `fijar_vencimiento` (`drop function`), para que nadie cambie vencimientos sin dejar rastro.

- [ ] **Step 1: Pruebas SQL que fallan** en `esquema.test.ts` (nuevo `describe('pagos')`): registrar crea fila con monto = mensualidad del gym, fecha = hoy, vence_antes/despues correctos; un dueño de otro gym no la ve ni puede anularla (`sin_permiso`); anular devuelve `clientes.vence` a `vence_antes` y marca `anulado`; anular un pago que no es el último no anulado del cliente lanza `pago_no_es_el_ultimo`; anular dos veces lanza `pago_no_es_el_ultimo`; cliente final no puede leer `pagos`; `pagos_entre` excluye fechas fuera del rango; `fijar_vencimiento` ya no existe; gym suspendido → `suspendido` (mismo comportamiento que hoy en registrar_pago).
- [ ] **Step 2:** `npx jest supabase-tests` → FAIL.
- [ ] **Step 3:** Escribe la migración. RLS en `pagos`: select para el dueño de ese gym y el super admin; sin insert/update/delete directos. Grants: `revoke all on pagos from anon, authenticated, public; grant select on pagos to authenticated;` y `grant execute` de las funciones nuevas solo a authenticated (revoke de public/anon). `anular_pago` pasa por `cliente_de_mi_gym` y compara con el último pago no anulado (`order by creado desc limit 1`).
- [ ] **Step 4:** `npx jest supabase-tests` → PASS.
- [ ] **Step 5: Pruebas de memoria que fallan** (mismos casos que el Step 1, en las pruebas de `memoria`), con `ErrorApp('pago_no_es_el_ultimo')` y el mensaje "Ese pago ya no es el último de este cliente. Revisa la lista." Añade ese código a `errores.ts`. `datosDemo.ts` trae unos 8 pagos de ejemplo del mes actual y el anterior (con un anulado) para que el historial no salga vacío en la demo.
- [ ] **Step 6:** Implementa en `memoria.ts` y `supabase.ts` (`rpc('registrar_pago')`, `rpc('anular_pago', { p_pago })`, `rpc('pagos_entre', { p_desde, p_hasta })`, convirtiendo snake_case → camelCase). Ajusta `usePagos.ts` para que compile (guarda el `Pago` devuelto y deshace con `anularPago(pago.id)`); el rediseño de la pantalla es la Task 2.
- [ ] **Step 7:** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 8:** Commit "Guardar cada pago en una tabla".

### Task 2: Pantalla del dueño "quién pagó" (lienzo 9)

**Files:**
- Modify: `app-web/src/pantallas/dueno/Pagos.tsx`, `Grupos.tsx`, `FilaCliente.tsx`, `usePagos.ts`, pruebas en `app-web/src/pantallas/dueno/__tests__/`.
- Possibly create: `app-web/src/dominio/dinero.ts` (`soles(n: number): string` → "S/ 70", "S/ 6 580") con su prueba.

**Interfaces:**
- Consumes: `registrarPago`, `anularPago`, `pagos(desde, hasta)`, `clientesDelGym`, `miGimnasio().mensualidad`.
- Produces: `soles(n)`; enlace "Ver pagos" a la ruta `/dueno/pagos` (la crea la Task 3; hasta entonces puede fallar al navegar, no al renderizar).

- [ ] **Step 1: Pruebas que fallan:** encabezado "Te deben S/ 140" con 2 vencidos y mensualidad 70; los tres grupos muestran su número; tocar un grupo filtra; buscar "jose" encuentra "José Torres" y oculta los grupos seleccionados; sin resultados → "No hay nadie con ese nombre"; "Pagó hoy" cambia la fila a "Pagó hoy S/ 70" con botón "Deshacer" y el cliente pasa a Al día; "Deshacer" la devuelve; un cliente que ya pagó hoy (pago no anulado con fecha de hoy al cargar) sale así desde el inicio; error `pago_no_es_el_ultimo` al deshacer → mensaje y la lista se vuelve a pedir; doble toque rápido en "Pagó hoy" → un solo `registrarPago`; `soles(6580)` = "S/ 6 580".
- [ ] **Step 2:** Corre esas pruebas → FAIL.
- [ ] **Step 3:** Implementa siguiendo `.superpowers/lienzo/Dueno.html` (orden, textos, colores de grupo, aro negro en el grupo elegido, fecha larga "Miércoles 23 de diciembre", barra fija "Nuevo cliente"). Quita el aviso de 8 segundos: "Deshacer" se queda en la fila mientras el pago de hoy siga vigente. Conserva "Dar de baja" y el bloqueo de una operación a la vez.
- [ ] **Step 4:** Pruebas → PASS; `npx tsc --noEmit`.
- [ ] **Step 5:** Commit "Pantalla de pagos como en el diseño".

### Task 3: Historial de pagos del dueño (lienzo 15)

**Files:**
- Create: `app-web/app/dueno/pagos.tsx`, `app-web/src/pantallas/dueno/Historial.tsx`, prueba.
- Modify: `app-web/app/dueno/_layout.tsx` si hace falta registrar la ruta; `app-web/src/dominio/fechas.ts` si falta un nombre de mes.

**Interfaces:**
- Consumes: `pagos(desde, hasta)`, `soles(n)`, `Gimnasio.hojaUrl` (lo añade la Task 7; aquí usa `gimnasio.hojaUrl ?? null` solo si ya existe el campo; si no existe todavía, añádelo ahora a `Gimnasio` como `hojaUrl: string | null` con valor `null` en memoria y en supabase.ts, y la Task 7 lo llena).

- [ ] **Step 1: Pruebas que fallan:** con pagos de diciembre (uno anulado) muestra "Cobraste S/ 140" y "2 pagos en diciembre" y no lista el anulado; elegir "Noviembre" cambia lista y total; sin pagos → "Todavía no hay pagos este mes"; el botón "Abrir en Google Sheets" sale solo con `hojaUrl` y abre esa dirección (`Linking.openURL`); el selector ofrece el mes actual y los 5 anteriores.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementa según `.superpowers/lienzo/Pagos.html`. Pide `pagos(primerDiaDelMes, ultimoDiaDelMes)` al cambiar de mes. Debajo del botón: "La hoja se actualiza sola con cada pago."
- [ ] **Step 4:** PASS + tsc.
- [ ] **Step 5:** Commit "Historial de pagos del dueño".

### Task 4: Cámara del QR con código escrito a mano (lienzo 12)

**Files:**
- Modify: `app-web/src/pantallas/cliente/Entrada.tsx`, `app-web/src/pantallas/dueno/QrGimnasio.tsx`, `app-web/src/datos/memoria.ts`, `app-web/src/datos/datosDemo.ts`, la migración de la Task 1, pruebas.

**Interfaces:**
- Produces: `codigoEscrito(texto: string): string` en `src/dominio/qr.ts` (o junto a `PREFIJO_QR`) → `PREFIJO_QR + texto.trim().toLowerCase()`; `registrarEntrada` sigue recibiendo el texto completo del QR.

- [ ] **Step 1: Pruebas que fallan:** `codigoEscrito('  FUERZA24 ')` = `'gymapp:entrada:fuerza24'`; la pantalla muestra "Apunta al QR de la puerta", "Se marca solo, no tienes que tocar nada.", "¿No lo lee? Escribe el código que está debajo del QR" y botón "Entrar"; escribir el código y tocar "Entrar" llama `registrarEntrada('gymapp:entrada:fuerza24')`; el cartel del dueño muestra el código en grande bajo el QR. SQL: los gyms nuevos reciben un `codigo_qr` de 8 caracteres del alfabeto `abcdefghjkmnpqrstuvwxyz23456789`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** En la migración nueva: función `nuevo_codigo_qr()` y `alter table gimnasios alter column codigo_qr set default nuevo_codigo_qr()` (los gyms ya creados conservan su código). Memoria/datosDemo: códigos demo cortos (p. ej. `fuerza24`). Pantalla según `.superpowers/lienzo/Camara.html`, conservando permisos de cámara y resultados actuales.
- [ ] **Step 4:** PASS + tsc.
- [ ] **Step 5:** Commit "Cámara del QR y código escrito a mano".

### Task 5: Rutinas y progreso como en el diseño (lienzo 13 y 14)

**Files:**
- Modify: `app-web/src/pantallas/cliente/Rutinas.tsx`, `app-web/src/pantallas/cliente/Progreso.tsx`, `app-web/src/dominio/rutinas.ts` si hace falta, pruebas.
- Create: `app-web/src/componentes/GraficoLinea.tsx` (react-native-svg) con prueba.

**Interfaces:**
- Consumes: `catalogo()`, `miCliente().rutinaId`, `miGimnasio().equipo`, `miProgreso()`.

- [ ] **Step 1: Pruebas que fallan:** Rutinas: filtros "Todas" + un chip por objetivo presente en el catálogo; la rutina del cliente sale primera, en azul, con "Tu rutina"; cada tarjeta dice "<Nivel>, N ejercicios" y marca sus días L M X J V S D; "Hay 1 rutina que no ves porque tu gym no tiene pesas rusas." cuando aplica (plural correcto con 2). Progreso: un chip por ejercicio con registros; "Tu mejor peso en <ejercicio>" + "<n> kg"; "<x> kg más que la primera vez" (oculto si x ≤ 0); tocar un punto del gráfico muestra su peso; "Últimas veces" con las 4 más recientes "<fecha> <kg> kg × <reps>"; sin registros → mensaje actual.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementa según `.superpowers/lienzo/Rutinas.html` y `Progreso.html`. Los días de una rutina salen de sus `dias` (mapea a letras con la misma regla que `diaDeHoy`, lunes = 0). Conserva "Cerrar sesión" en Progreso.
- [ ] **Step 4:** PASS + tsc.
- [ ] **Step 5:** Commit "Rutinas y progreso como en el diseño".

### Task 6: Subir videos (lienzo 16) y videos tipo GIF

**Files:**
- Modify: migración de la Task 1, `app-web/supabase-tests/auth-simulado.sql` (esquema `storage` simulado: `storage.buckets`, `storage.objects` con `bucket_id`, `name`, `owner`), `tipos.ts`, `repositorio.ts`, `memoria.ts`, `supabase.ts`, `config.ts`, `app-web/src/componentes/VideoEjercicio.tsx`, `app-web/src/pantallas/admin/Gimnasios.tsx`, pruebas.
- Create: `app-web/app/admin/video.tsx`, `app-web/src/pantallas/admin/SubirVideo.tsx`, `app-web/src/datos/elegirArchivo.ts` (abre `<input type="file" accept="video/*">` en web y devuelve `File | null`).

**Interfaces:**
- Produces:
  - `config.ts`: `TAMANO_MAXIMO_VIDEO_MB = 50`, `TIPOS_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime']`.
  - `ejerciciosTodos(): Promise<Ejercicio[]>` (super admin).
  - `videos(gimnasioId: string | null): Promise<Record<string, string>>` — ejercicioId → url; `null` = videos comunes.
  - `subirVideo(ejercicioId: string, archivo: Blob & { type: string; size: number }, gimnasioId: string | null): Promise<string>` → url pública. Valida tipo y tamaño antes de subir (`ErrorApp('video_invalido')`, mensaje "El video debe ser MP4, WebM o MOV y pesar menos de 50 MB.").
  - SQL: tabla `videos_gym(gimnasio_id uuid references gimnasios, ejercicio_id text references ejercicios, url text not null, primary key (gimnasio_id, ejercicio_id))`; RLS select para miembros de ese gym y super admin; función `poner_video(p_ejercicio text, p_gimnasio uuid, p_url text)` solo super admin (`p_gimnasio` null = común en `ejercicios.video_url`). Bucket `videos` (público, `file_size_limit` 52428800, tipos de `TIPOS_VIDEO`) y políticas de `storage.objects`: insert/update/delete solo si `bucket_id = 'videos'` y es super admin.
  - `catalogo()` devuelve en cada ejercicio el video del gym si existe, si no el común.
- [ ] **Step 1: Pruebas que fallan:** SQL: dueño o cliente que llama `poner_video` → `sin_permiso`; cliente ve en `videos_gym` solo los de su gym; memoria/supabase: `catalogo()` prefiere el video del gym; `subirVideo` rechaza 51 MB y `image/png` sin llamar a Storage; pantalla: elegir ejercicio y alcance, estado "Este ejercicio no tiene video" → tras subir "Video publicado" y "Tus clientes ya lo ven en <ejercicio>."; con "Solo un gym" aparece la lista de gyms; botón "Ver como cliente" muestra el reproductor. `VideoEjercicio` reproduce en bucle, silenciado, automático y sin controles.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementa. Ruta de archivo en Storage: `comun/<ejercicio>-<marcaDeTiempo>.<ext>` o `<gimnasioId>/<ejercicio>-<marcaDeTiempo>.<ext>`. Memoria guarda una url `memoria://videos/...` (no hace falta reproducirla en pruebas). Botón "Subir videos" en la pantalla de gimnasios del super admin. Textos según `.superpowers/lienzo/SubirVideo.html` (con "Solo un gym" en vez de un gym fijo, y "Graba de 10 a 20 segundos, sin sonido.").
- [ ] **Step 4:** PASS + tsc.
- [ ] **Step 5:** Commit "Subir videos de ejercicios".

### Task 7: Copia de pagos en Google Sheets (lienzo 17) y guías

**Files:**
- Modify: migración de la Task 1 (columna `gimnasios.hoja_url text`, en `listar_gimnasios` y columnas visibles al dueño; el super admin la cambia con `actualizarGimnasio`), `tipos.ts` (`hojaUrl`), `memoria.ts`, `supabase.ts`, `app-web/src/pantallas/admin/TarjetaGimnasio.tsx` (campo "Dirección de la hoja de Google"), `app-web/GUIA.md`, `app-web/CONFIGURAR-SUPABASE.md`.
- Create: `supabase/functions/hoja-pagos/fila.ts` (lógica pura, sin imports de Deno), `supabase/functions/hoja-pagos/index.ts` (Deno), `app-web/supabase-tests/hoja.test.ts`, `app-web/CONFIGURAR-GOOGLE-SHEETS.md`.

**Interfaces:**
- Produces (en `fila.ts`):
  - `filaDePago(p: { fecha: string; nombreCliente: string; monto: number; venceDespues: string; anulado: boolean }): (string | number)[]` → `['22/12/2026', 'Camila Rojas', 70, '21/01/2027', 'Pagado']`; anulado → `[..., '', 'Anulado']`.
  - `idDeHoja(url: string): string | null` (saca el id de `https://docs.google.com/spreadsheets/d/<id>/...`).
  - `ENCABEZADO = ['Fecha', 'Cliente', 'Monto (S/)', 'Vence', 'Estado']`.
  - `filaDeRango(rango: string): number | null` (de `'Pagos!A7:E7'` saca 7).
- `index.ts`: recibe el webhook de `pagos` (INSERT/UPDATE), exige la cabecera `x-secreto-hoja` = secreto `HOJA_SECRETO` (si no, 401), y con la service role procesa en orden todos los pagos de ese gym con `hoja_pendiente = true`: sin `fila_hoja` → append (guarda la fila devuelta); con `fila_hoja` → update de esa fila. Marca `hoja_pendiente = false` solo si Google respondió bien. Gym sin `hoja_url` → no hace nada. Token de Google: JWT RS256 firmado con WebCrypto usando el secreto `GOOGLE_CUENTA_SERVICIO` (JSON de la cuenta de servicio), alcance `https://www.googleapis.com/auth/spreadsheets`. Ningún celular sale hacia Google.
- SQL: `anular_pago` vuelve a poner `hoja_pendiente = true`.

- [ ] **Step 1: Pruebas que fallan** (`hoja.test.ts`, proyecto sql de Jest): `filaDePago` pagado y anulado; fechas en formato dd/mm/aaaa; `idDeHoja` con url válida, con `?gid=`, y con texto cualquiera → null; `filaDeRango`. SQL: el dueño no puede cambiar `hoja_url`; `anular_pago` deja `hoja_pendiente = true`. Memoria: `actualizarGimnasio(id, { hojaUrl })` y validación de que la url sea de Google Sheets (`ErrorApp('hoja_invalida')`, "Pega la dirección de una hoja de Google Sheets.").
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementa `fila.ts`, `index.ts`, SQL, campo en la tarjeta del gym.
- [ ] **Step 4:** PASS + tsc (el `index.ts` de Deno queda fuera de tsc de la app; revisa a mano que importe `./fila.ts` con extensión).
- [ ] **Step 5:** Guías: `CONFIGURAR-GOOGLE-SHEETS.md` paso a paso para F (crear proyecto en Google Cloud, activar Sheets API, crear cuenta de servicio y su clave JSON, crear la hoja con el encabezado, compartirla como Editor con el correo de la cuenta de servicio y como Lector con el dueño, `supabase secrets set GOOGLE_CUENTA_SERVICIO=... HOJA_SECRETO=...`, `supabase functions deploy hoja-pagos --no-verify-jwt`, crear el Database Webhook sobre `pagos` INSERT y UPDATE con la cabecera `x-secreto-hoja`, pegar la dirección en la tarjeta del gym). `GUIA.md`: historial, deshacer, subir videos (y la respuesta GIF/MP4), hoja. `CONFIGURAR-SUPABASE.md`: aplicar la migración nueva.
- [ ] **Step 6:** Commit "Copia de los pagos en Google Sheets".
