# Guía de manejo

La web tiene tres partes: **cliente** (mensualidad, entrada con QR, rutinas, progreso),
**dueño** (pagos, clientes, QR de la entrada) y **super admin** (tú: los gimnasios que te pagan).

- [Abrirla en tu computadora](#abrirla-en-tu-computadora)
- [Modo demo](#modo-demo)
- [Qué archivo tocar](#qué-archivo-tocar)
- [Ejercicios y rutinas](#ejercicios-y-rutinas)
- [Cosas del día a día](#cosas-del-día-a-día)
- [Pagos guardados, historial y hoja de Google](#pagos-guardados-historial-y-hoja-de-google)
- [Videos de los ejercicios](#videos-de-los-ejercicios)
- [Correr las pruebas](#correr-las-pruebas)
- [Publicar en internet](#publicar-en-internet)
- [Si algo falla](#si-algo-falla)

## Abrirla en tu computadora

Solo la primera vez:

1. Instala **Node.js** (versión LTS) desde <https://nodejs.org>.
2. Instala **GitHub Desktop** desde <https://desktop.github.com> e inicia sesión con tu cuenta.
3. En GitHub Desktop: **File** → **Clone repository** → pestaña **GitHub.com** → elige
   `LRgonzalezB/saas-para-gimnasios` → **Clone**. Así podrás subir tus cambios después.
4. Instala **VS Code**. En GitHub Desktop: **Repository** → **Open in Visual Studio Code**.
   En VS Code, **Terminal** → **New Terminal**.
5. Escribe `cd app-web` y Enter.
6. Escribe `npm install` y Enter. Tarda unos minutos.

Cada vez que quieras verla:

1. En la terminal, dentro de `app-web`: `npx expo start --web`
2. Se abre en el navegador (si no, entra a <http://localhost:8081>).
3. Guarda un archivo y la página se actualiza sola.
4. Para apagarla: `Ctrl + C` en la terminal.

### Verla en tu celular

1. Celular y computadora en el **mismo wifi**.
2. Busca la IP de tu computadora. En Windows: escribe `ipconfig` en otra terminal y copia la
   "Dirección IPv4". En Mac: Ajustes → Wi-Fi → Detalles.
3. En el celular abre `http://ESA-IP:8081` (ejemplo: `http://192.168.1.20:8081`).

Así **la cámara no funciona** (el navegador solo la permite en direcciones `https`).
Debajo de la cámara, en **"¿No lo lee? Escribe el código que está debajo del QR"**, escribe el
código y toca **Entrar**. O prueba la cámara con la web ya publicada.

## Modo demo

Toca **Ver demo** y elige **Cliente**, **Dueño** o **Super admin**. No pide contraseña.

| Botón | Quién es | Cuenta interna |
|---|---|---|
| Cliente | Lucía Ramos | 900000001 |
| Dueño | Dueño de "Gym Fuerza Barrio" | 900000002 |
| Super admin | Tú | 900000003 |

La contraseña interna de las tres es `demo1234`. Esas cuentas **no se escriben** en el
formulario de "Entrar": la demo se abre solo con los botones.

- Los datos son inventados. Al recargar la página vuelve todo a como estaba.
- Los códigos de invitación creados en la demo no se pueden canjear.
- Para probar la entrada como cliente: pestaña **Entrada** y escribe `fuerza24`.

## Qué archivo tocar

La web está dentro de `app-web/`. En la raíz del repositorio (fuera de `app-web/`) están
`supabase/` (tablas, datos iniciales y `functions/hoja-pagos`, la que copia los pagos en Google Sheets) y `.github/workflows/pages.yml` (la publicación).

| Carpeta | Qué hay |
|---|---|
| `app/` | Las direcciones de la web (`/login`, `/dueno`...). Casi no se toca. |
| `src/pantallas/` | Lo que se ve en cada pantalla: `cliente/`, `dueno/`, `admin/`, y `Login.tsx` |
| `src/componentes/` | Piezas repetidas: botón, campo, tarjeta, pase verde o rojo |
| `src/dominio/` | Las reglas: fechas, mensualidades, rutinas, mensaje de WhatsApp |
| `src/datos/` | De dónde salen los datos: demo y Supabase |
| `src/config.ts` | Números fijos (días, avisos) |
| `src/tema.ts` | Colores, letras y tamaños |

| Quiero cambiar... | Archivo | Qué buscar |
|---|---|---|
| Colores | `src/tema.ts` | `colores` |
| Tamaño de letra, botones | `src/tema.ts` | `tamano`, `altoBoton` |
| La frase de bienvenida | `src/pantallas/Login.tsx` | `FRASE` |
| Otros textos | el archivo de esa pantalla en `src/pantallas/` | busca el texto con `Ctrl + Shift + F` |
| Nombres de las pestañas del cliente | `app/cliente/_layout.tsx` | `PESTANAS` |
| Mensaje de WhatsApp | `src/dominio/contacto.ts` | `enlaceWhatsApp` |
| Días antes de avisar "vence pronto" | `src/config.ts` | `DIAS_AVISO` |
| Precios, nombres y clientes **de la demo** | `src/datos/datosDemo.ts` | `mensualidad`, `cuotaSaas`, `CLIENTES` |
| Precios **reales** de un gym | Supabase → Table Editor → `gimnasios` | `mensualidad`, `cuota_saas` |

Los precios reales se escriben al crear cada gimnasio; la tabla solo es para corregirlos.

**Días que dura la mensualidad (30):** se cambia en **dos** sitios.

1. `src/config.ts` → `DIAS_MENSUALIDAD`
2. Supabase → SQL Editor, con el mismo número:

```sql
create or replace function dias_mensualidad() returns int
language sql immutable set search_path = public, pg_temp
as $$ select 30 $$;
```

Si algún título dice "esta semana" y cambias `DIAS_AVISO`, ajústalo en
`src/pantallas/dueno/Grupos.tsx`.

## Ejercicios y rutinas

El catálogo real vive en Supabase y es el mismo para todos los gyms. Pega esto en
**SQL Editor** y cambia lo que está entre comillas.

Ejercicio nuevo (el `id` no puede repetirse, sin espacios):

```sql
insert into ejercicios (id, nombre, pasos, video_url) values
  ('peso_muerto', 'Peso muerto', array[
    'Pies bajo la barra.',
    'Sube con la espalda recta.'
  ], null);
```

Rutina nueva (cada `ejercicio_id` debe existir; pon al menos un día):

```sql
insert into rutinas (id, nombre, objetivo, nivel, entrenador, equipo, dias) values
  ('mi-rutina', 'Mi rutina', 'Fuerza', 'Principiante', 'Nombre del entrenador',
   array['barra'],
   '[
     {"nombre":"Lunes · Espalda","dia_semana":0,"ejercicios":[{"ejercicio_id":"peso_muerto","series":"4 × 8"}]}
   ]');
```

- `dia_semana` es el día en que toca: 0 lunes, 1 martes, 2 miércoles, 3 jueves, 4 viernes,
  5 sábado, 6 domingo. Ponlo en todos los días; los demás días la app dice que toca descansar.
- `equipo` solo acepta: `'barra'`, `'mancuernas'`, `'maquinas'`, `'pesas rusas'`.
  Si no necesita nada: `'{}'`.
- Un gym solo ve las rutinas de su equipo. Márcalo en **Super admin**, en la tarjeta del gym.
  Un gym recién creado no tiene equipo marcado.
- Para corregir algo que ya existe, usa **Table Editor**. Volver a pegar `seed.sql` no lo cambia.
- Videos: ver [Videos de los ejercicios](#videos-de-los-ejercicios).
- El catálogo de la demo está aparte, en `src/datos/datosDemo.ts`.

## Cosas del día a día

- **Cada inicio de mes** tus gimnasios vuelven solos a **"Debe"**: "Pagado" vale solo para el
  mes en que lo marcaste (hora de Perú). No tienes que hacer nada. Si marcaste uno por error,
  toca **"Quitar pagado"** en su tarjeta.
- **Invitar:** el código se manda por WhatsApp; el enlace abre la pantalla del código y la
  persona usa el **mismo celular** al que la invitaste. El cliente sale en Pagos desde que el
  dueño lo invita (aunque todavía no haya creado su cuenta).
- **Dar de baja:** en Pagos, cada cliente tiene **"Dar de baja"** (pide confirmar). Deja de salir
  en la lista y en "Te deben", y ya no puede marcar su entrada. Si vuelve y **no** había creado
  su cuenta, el dueño lo invita otra vez con el mismo celular. Si **sí** tenía cuenta, en
  SQL Editor: `update clientes set activo = true where celular = '987654321';`
- **El QR de la entrada:** dueño → "QR de la entrada" → imprime esa pantalla (o una captura). Debajo del QR
  sale el código escrito.
- **Si alguien fotografía el QR** (podría marcar entrada desde su casa), cámbialo. En SQL Editor,
  con el nombre exacto del gym:
  `update gimnasios set codigo_qr = nuevo_codigo_qr() where nombre = 'Gym Fuerza Barrio';`
  Después el dueño vuelve a imprimir "QR de la entrada": el QR viejo deja de servir.
- **iPhone y la cámara:** para leer el QR, el iPhone descarga un lector de internet la primera
  vez. Si no lee, en **"¿No lo lee? Escribe el código que está debajo del QR"** escribe el
  código impreso bajo el QR y toca **Entrar** (da igual mayúsculas o espacios).
- Todavía **no hay "olvidé mi contraseña"**.

## Pagos guardados, historial y hoja de Google

- **Cada "Pagó hoy" queda guardado** (fecha, cliente, monto y hasta cuándo vence). Nada se
  borra: "Deshacer" lo marca como anulado.
- **Deshacer:** el mismo día, el botón del cliente cambia a **"Deshacer"**. Devuelve el
  vencimiento a como estaba. Solo se puede deshacer el **último** pago de ese cliente: si
  otro celular le registró uno después, sale "Ese pago ya no es el último de este cliente.
  Revisa la lista." y no cambia nada.
- **Historial:** en Pagos, arriba, **"Ver pagos"**. Muestra lo cobrado en el mes y cada pago
  (los anulados no salen ni suman). Toca otro mes para verlo.
- **Hoja de Google:** si el gym tiene hoja, en el historial sale **"Abrir en Google Sheets"**.
  Cada pago se copia solo en la hoja; al deshacer, su fila dice **Anulado**. La hoja es solo
  para ver: los cambios se hacen en la app. Instalarla (una vez) y crear la hoja de cada gym:
  [CONFIGURAR-GOOGLE-SHEETS.md](CONFIGURAR-GOOGLE-SHEETS.md). La dirección se pega en
  **Super admin**, en la tarjeta del gym: **"Dirección de la hoja de Google"** → **Guardar hoja**
  (vacía y guardada, el gym deja de tener hoja). El dueño no la puede cambiar.
- En el **modo demo** la hoja no existe: los pagos solo se ven en la app.

## Videos de los ejercicios

Como super admin: **Gimnasios** → **Subir videos**.

1. Elige el **ejercicio**.
2. **Quién lo ve:** **Todos los gyms** (el video común) o **Solo un gym** (por ejemplo, con la
   máquina de ese gym). El de un gym le gana al común solo en ese gym.
3. **Grabar o elegir video**. Al terminar dice **Video publicado**. Para reemplazarlo:
   **Cambiar video**. **Ver como cliente** muestra cómo lo verá el cliente.

**¿GIF o video?** Mejor **video MP4 corto**: de **10 a 20 segundos y sin sonido**. La app lo
reproduce solo y en bucle, como un GIF, pero pesa mucho menos y se ve más nítido (un GIF de
calidad parecida pesa varias veces más y se ve borroso). Máximo **50 MB** por archivo; si es
más grande o no es un video, la app lo rechaza antes de subirlo. También acepta `.webm` y
`.mov`. Consejos: graba en horizontal o cuadrado, con el ejercicio completo en la imagen y
buena luz.

## Correr las pruebas

Sirven para saber si un cambio rompió algo. Dentro de `app-web`:

```
npx jest
npx tsc --noEmit
```

`jest` debe terminar sin "failed". `tsc` no debe escribir nada.
**Ojo:** algunas pruebas tienen valores fijos. Si cambias algo a propósito, pueden fallar
aunque la web esté bien, y **mientras fallen no se publica**:

| Si cambias... | Revisa estas pruebas (dentro de `src/`) |
|---|---|
| `DIAS_MENSUALIDAD` | `__tests__/tema.test.ts`, `dominio/__tests__/membresia.test.ts`, `datos/__tests__/memoria.test.ts`, `pantallas/dueno/__tests__/Pagos.test.tsx` |
| `DIAS_AVISO` | `dominio/__tests__/membresia.test.ts`, `pantallas/dueno/__tests__/Pagos.test.tsx` |
| Precios de la demo | `pantallas/dueno/__tests__/Pagos.test.tsx`, `pantallas/admin/__tests__/Gimnasios.test.tsx` |
| Nombres de la demo | `datos/__tests__/memoria.test.ts`, `pantallas/cliente/__tests__/Entrada.test.tsx` |
| Colores | `__tests__/tema.test.ts` |
| Textos | la prueba de esa pantalla (carpetas `__tests__`); el mensaje de error dice cuál |

Qué hacer: en el mensaje de `jest`, `Expected` es lo que la prueba esperaba y `Received` lo que
salió. Si `Received` es justo tu cambio, pon el valor nuevo en esa prueba y vuelve a correr
`npx jest`. Si no lo tienes claro, pide ayuda pegando el mensaje completo, o deshaz el cambio.

## Publicar en internet

La web quedará en <https://lrgonzalezb.github.io/saas-para-gimnasios>.

El repositorio debe ser **público** (con una cuenta gratis de GitHub, Pages no funciona en
repositorios privados).

Solo la primera vez, en tu repositorio `LRgonzalezB/saas-para-gimnasios`:

1. **Settings** → **Pages** → en **Source** elige **GitHub Actions**.
2. Si ya tienes Supabase: **Settings** → **Secrets and variables** → **Actions** →
   **New repository secret**. Crea estos dos, con esos nombres exactos:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`

   Sin ellos la web se publica igual, pero solo funciona la demo.

### Subir tus cambios (así se publican)

Con **GitHub Desktop** (recomendado; usa la carpeta que clonaste):

1. Arriba, **Current branch** debe decir `main`.
2. Antes de empezar a editar: **Fetch origin** y, si aparece, **Pull origin**.
3. Haz tus cambios en VS Code y guarda.
4. En GitHub Desktop, pestaña **Changes**: revisa la lista de archivos.
5. Abajo a la izquierda escribe qué cambiaste en **Summary** → **Commit to main**.
6. Arriba, **Push origin**.

Para un cambio pequeño, sin instalar nada: en github.com abre el archivo → icono del **lápiz** →
edita → **Commit changes...** → **Commit directly to the `main` branch** → **Commit changes**.

Si usas **Add file** → **Upload files**, **nunca** subas `.env` ni la carpeta `node_modules`.

Después de subir:

1. Pestaña **Actions** → "Publicar en GitHub Pages". Espera el check verde (unos minutos).
2. Para publicar otra vez sin cambios (por ejemplo, tras crear los secretos):
   **Actions** → "Publicar en GitHub Pages" → **Run workflow**.

La dirección de la web va en el mensaje de WhatsApp gracias a `EXPO_PUBLIC_URL_APP` (el
enlace lleva directo a la pantalla del código, `/invitacion`), que ya
está puesta en `.github/workflows/pages.yml`. Si cambias el nombre del repositorio o usas
otro alojamiento, cambia allí `EXPO_PUBLIC_URL_APP` y `EXPO_PUBLIC_BASE_URL`. Sin
`EXPO_PUBLIC_URL_APP`, la invitación no dice a dónde entrar.

## Si algo falla

| Qué pasa | Qué hacer |
|---|---|
| "Falta configurar el servidor" | Faltan los datos de Supabase (`.env` o los secretos). La demo funciona igual. |
| Cambié `.env` y no pasa nada | Apaga con `Ctrl + C` y usa `npx expo start --web --clear` |
| "Ese celular ya tiene una cuenta" | Ver "Alguien se quedó a medias" en [CONFIGURAR-SUPABASE.md](CONFIGURAR-SUPABASE.md) |
| Un pago no aparece en la hoja de Google | Ver "Si algo falla" en [CONFIGURAR-GOOGLE-SHEETS.md](CONFIGURAR-GOOGLE-SHEETS.md) |
| Windows: "running scripts is disabled on this system" | En VS Code abre una terminal **Command Prompt** (flecha junto al `+` de la terminal). O en PowerShell escribe `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, responde `S` o `Y`, y repite |
| La publicación sale en rojo | **Actions** → abre la ejecución en rojo y mira qué paso falló |
