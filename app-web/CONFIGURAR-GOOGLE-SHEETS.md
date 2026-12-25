# Configurar la hoja de Google Sheets con los pagos

Cada vez que el dueño toca **"Pagó hoy"**, la app agrega una fila en una hoja de Google
Sheets de su gym. Si toca **"Deshacer"**, esa fila queda como **Anulado**. El dueño abre la
hoja desde la app (**Ver pagos** → **Abrir en Google Sheets**) o desde su Google Drive.

La hoja es **solo para ver**: los cambios se hacen en la app. Si alguien escribe en la hoja,
la app no se entera.

Cómo funciona (no hace falta entenderlo para instalarlo): Supabase avisa a una pequeña
función (la **Edge Function** `hoja-pagos`, en `supabase/functions/hoja-pagos/`) cada vez que
cambia la tabla `pagos`. La función entra a Google con una **cuenta de servicio** (un usuario
de Google para programas) y escribe la fila. A Google solo van fecha, nombre, monto,
vencimiento y estado: **nunca el celular**.

La parte A (Google Cloud) y la parte B (Supabase) se hacen **una sola vez**. La parte C se
repite con **cada gimnasio**. Los nombres de los menús pueden cambiar un poco con el tiempo.

- [A. Google Cloud: la cuenta de servicio](#a-google-cloud-la-cuenta-de-servicio)
- [B. Supabase: la función y el aviso](#b-supabase-la-función-y-el-aviso)
- [C. Una hoja para cada gimnasio](#c-una-hoja-para-cada-gimnasio)
- [Si algo falla](#si-algo-falla)

## A. Google Cloud: la cuenta de servicio

1. Entra a <https://console.cloud.google.com> con tu cuenta de Google.
2. Arriba, junto al logo, abre la lista de proyectos → **New project** (Proyecto nuevo).
   Nombre: `gym-app-hojas`. **Create**. Espera y elige ese proyecto en la lista de arriba.
3. Activa la API de Sheets: menú ☰ → **APIs & Services** → **Library** (Biblioteca) →
   busca **Google Sheets API** → ábrela → **Enable** (Habilitar).
4. Crea la cuenta de servicio: menú ☰ → **IAM & Admin** → **Service Accounts** →
   **Create service account**.
   - Nombre: `hoja-pagos`. **Create and continue**.
   - En "permisos" (roles) **no elijas nada**: **Continue** → **Done**.
5. En la lista, copia el **correo** de la cuenta nueva. Se parece a
   `hoja-pagos@gym-app-hojas.iam.gserviceaccount.com`. Lo usarás en la parte C.
6. Crea su clave: toca la cuenta → pestaña **Keys** (Claves) → **Add key** →
   **Create new key** → **JSON** → **Create**. Se descarga un archivo `.json`.

**Ese archivo es una contraseña.** Quien lo tenga puede escribir en tus hojas.

- **Nunca** lo subas a GitHub ni lo guardes dentro de la carpeta del proyecto.
- No lo pegues en `.env` ni en `.env.example`: la app no lo necesita.
- Solo va en los secretos de Supabase (parte B). Después puedes borrarlo de tu computadora.
- Si se te escapa, en **Keys** bórralo, crea otro y cámbialo en Supabase.

## B. Supabase: la función y el aviso

Antes: ya debes haber pegado `supabase/migrations/20261222000000_pagos_videos_hoja.sql`
(ver [CONFIGURAR-SUPABASE.md](CONFIGURAR-SUPABASE.md)). Esa migración crea la columna
`hoja_url` y lo que usa la función.

### B1. Los dos secretos

1. Inventa un **secreto del aviso**: un texto largo que nadie adivine. Para sacarlo, en la
   terminal de VS Code escribe:

   ```
   node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
   ```

   Copia lo que sale (48 letras y números). Lo usarás aquí y en el paso B3.
2. En Supabase: **Edge Functions** → **Secrets** (o **Project Settings** → **Edge Functions**).
   Agrega estos dos, con estos nombres exactos:

   | Name | Value |
   |---|---|
   | `HOJA_SECRETO` | el texto del paso 1 |
   | `GOOGLE_CUENTA_SERVICIO` | **todo** el contenido del archivo `.json` (ábrelo con el Bloc de notas o VS Code, `Ctrl + A`, `Ctrl + C`) |

   Guarda (**Save**).

Si prefieres la terminal, el primero también se puede poner así (desde la raíz del
repositorio, después del paso B2.1):

```
npx supabase secrets set HOJA_SECRETO=el-texto-del-paso-1
```

El JSON es más fácil pegarlo en la página, porque tiene varias líneas y comillas.

`SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` no los pongas: Supabase ya se los da a la función.

### B2. Subir la función

Se hace con la terminal. No hace falta instalar nada: `npx` lo descarga.

1. En VS Code, abre una terminal en la **raíz del repositorio** (la carpeta que tiene
   `supabase/` y `app-web/`; si estás en `app-web`, escribe `cd ..`).
2. Entra a tu cuenta de Supabase (abre el navegador; acepta):

   ```
   npx supabase login
   ```

3. Busca el **Reference ID** de tu proyecto: en Supabase, **Project Settings** → **General**
   → **Project ID** (unas 20 letras; también sale en la dirección
   `https://supabase.com/dashboard/project/ESTO`).
4. Conecta la carpeta con tu proyecto (cambia `tu-reference-id`; te pedirá la contraseña de
   la base de datos, la que guardaste al crear el proyecto):

   ```
   npx supabase link --project-ref tu-reference-id
   ```

5. Sube la función:

   ```
   npx supabase functions deploy hoja-pagos --no-verify-jwt
   ```

   `--no-verify-jwt` es necesario: el aviso de Supabase no entra con una sesión de la app;
   la función se protege con `HOJA_SECRETO`.
   Si dice que falta **Docker**, repite agregando `--use-api` al final.

6. Comprueba: **Edge Functions** debe mostrar `hoja-pagos`.

Si más adelante cambias algo en `supabase/functions/hoja-pagos/`, repite solo el paso 5.

### B3. El aviso (Database Webhook)

1. En Supabase: **Database** → **Webhooks** (puede estar en **Integrations** →
   **Database Webhooks**; si pide activarlo, **Enable webhooks**).
2. **Create a new hook**:
   - **Name:** `hoja-pagos`
   - **Table:** `pagos`
   - **Events:** marca **Insert** y **Update** (no Delete).
   - **Type of webhook:** **Supabase Edge Functions**.
   - **Edge Function:** `hoja-pagos`. **Method:** `POST`. **Timeout:** `10000`.
   - **HTTP Headers** → **Add a new header**:
     nombre `x-secreto-hoja`, valor: el texto de `HOJA_SECRETO` (el mismo del paso B1).
     Si ya aparece una cabecera `Authorization`, déjala.
3. **Create webhook**.

## C. Una hoja para cada gimnasio

Repite esto con cada gym que quiera su hoja.

1. Entra a <https://sheets.google.com> → **En blanco**.
2. Arriba a la izquierda, ponle de nombre **Pagos de** y el nombre del gym
   (ejemplo: `Pagos de Gym Fuerza Barrio`).
3. **Archivo** → **Configuración** → **Configuración regional**: **Perú**. **Guardar**.
   Así las fechas salen como `22/12/2026`.
4. Abajo, la pestaña dice **Hoja 1**: doble clic y cámbiala a **`Pagos`** (exacto, con P
   mayúscula; la función escribe en esa pestaña).
5. En la fila 1 escribe el encabezado, una palabra por celda, de **A1** a **E1**:

   | A | B | C | D | E |
   |---|---|---|---|---|
   | Fecha | Cliente | Monto (S/) | Vence | Estado |

   La fila 2 y las demás déjalas **vacías**: ahí escribe la app.
6. (Opcional) Para que lo anulado salga tachado y en gris: selecciona las columnas **A:E** →
   **Formato** → **Formato condicional** → en "Dar formato a las celdas si..." elige
   **La fórmula personalizada es** y escribe `=$E1="Anulado"` → estilo **tachado** y texto
   gris → **Listo**.
7. **Compartir** (botón arriba a la derecha):
   - Pega el correo de la cuenta de servicio (paso A5) → **Editor** → desmarca "Notificar" →
     **Enviar** (o **Compartir de todos modos**).
   - Pega el correo de Gmail del **dueño** → **Lector** → **Enviar**. Así la ve, pero no la
     puede cambiar.
8. Copia la dirección de la hoja (la barra del navegador). Se ve así:
   `https://docs.google.com/spreadsheets/d/1AbC.../edit`
9. En la app, como **super admin**: en la tarjeta del gym, pega la dirección en
   **"Dirección de la hoja de Google"** → **Guardar hoja**.
   Si sale "Pega la dirección de una hoja de Google Sheets.", copiaste otra cosa (por
   ejemplo, el enlace de un documento de Google Docs).
10. Prueba: como dueño de ese gym, toca **"Pagó hoy"** en un cliente. En unos segundos debe
    salir la fila en la hoja. Toca **"Deshacer"**: la fila debe decir **Anulado**.

Para quitarle la hoja a un gym: borra la dirección en su tarjeta y **Guardar hoja**. Los pagos
siguen guardados en la app.

**Si cambias la hoja de un gym** (guardas otra dirección), **todos los pagos se copian otra
vez** en la nueva, con el siguiente "Pagó hoy" de ese gym. La hoja anterior queda como estaba
y ya no se actualiza. Lo mismo pasa si quitas la dirección y la vuelves a poner, o si pegas
la misma hoja con la dirección escrita distinta (por ejemplo, con `#gid=0` al final): para que
las filas no salgan repetidas, antes de **Guardar hoja** borra el contenido de esa hoja desde
la fila 2.

Los pagos que ya existían antes de poner la hoja **también se copian** (todos los que
faltan), con el siguiente "Pagó hoy" de ese gym. La función copia de a 20 y para después de
un minuto (Google no deja escribir más de unas 60 filas por minuto); si eran muchos, el resto
sale con los pagos siguientes, o despiértala con el `curl` de [Si algo falla](#si-algo-falla).

### Cómo se ordena la hoja

Cada pago nuevo sale **abajo**, en el orden en que llegó (el más nuevo al final). Un pago
anulado **no se mueve**: su misma fila cambia a **Anulado**.

Para verla de otra forma **sin mover las filas** (la app recuerda en qué fila va cada pago),
usa una **vista de filtro**: **Datos** → **Vistas de filtro** → **Crear vista de filtro**
(el dueño, que es Lector, ve **Crear vista de filtro temporal**). En el encabezado salen
unos botoncitos:

- En **Fecha**: **Ordenar Z → A** para ver lo más nuevo arriba.
- En **Estado**: deja marcado solo **Pagado** para esconder los anulados.
- En **Cliente**: escribe un nombre para ver solo los pagos de esa persona.

La vista de filtro solo cambia lo que ves tú; para volver, ciérrala con la **X** de arriba a
la derecha. No uses **Datos** → **Ordenar hoja** ni **Crear un filtro** normal: esos sí
cambian la hoja para todos.

## Si algo falla

Primero mira qué dijo la función: Supabase → **Edge Functions** → `hoja-pagos` → **Logs**
(o **Invocations**). Ahí sale cada aviso y su error.

| Qué pasa | Qué hacer |
|---|---|
| No aparece nada en la hoja y en Logs no hay nada | Revisa el webhook (B3): tabla `pagos`, Insert y Update, función `hoja-pagos`. |
| Logs dice `401` o "sin permiso" | La cabecera `x-secreto-hoja` del webhook no es igual a `HOJA_SECRETO`. Cópialo otra vez en los dos lados, sin espacios. |
| "nada que copiar" | **Es normal.** Sale cuando la propia función guarda en qué fila quedó un pago (eso también es un cambio en `pagos`). No hay que hacer nada. |
| "el gym no tiene hoja" | Falta pegar la dirección en la tarjeta del gym (C9). |
| "Google no dio el permiso" | `GOOGLE_CUENTA_SERVICIO` no es el JSON completo. Pégalo otra vez, desde `{` hasta `}`. |
| "Google respondió 403" | La hoja no está compartida como **Editor** con el correo de la cuenta de servicio (C7), o falta activar la Google Sheets API (A3). |
| "Google respondió 400" y habla de "range" o "Pagos" | La pestaña no se llama exactamente `Pagos` (C4). |
| Las fechas salen como `12/22/2026` o raras | La configuración regional de la hoja no es Perú (C3). |
| "Google respondió 429" | Se escribieron demasiadas filas en un minuto (pasa al copiar muchos pagos viejos de una vez). Espera un minuto y despierta la función con el `curl` de abajo. |
| Un pago sale **dos veces** en la hoja | Muy raro: Google escribió la fila pero justo después falló el aviso a Supabase, y a los 2 minutos la función la volvió a copiar. Borra el **contenido** de la fila repetida de más arriba (selecciónala y tecla **Supr**; no borres la fila entera, para no mover las demás). Si después anulan ese pago, se marca en la fila de abajo. |
| Cambiaste algo en `fila.ts` o `index.ts` y no cambia nada | Vuelve a subir la función (B2, paso 5). |

Un pago que no se pudo copiar **no se pierde**: queda pendiente y se copia con el siguiente
pago de ese gym. Para no esperar, después de arreglar el problema puedes despertar la función
desde la terminal (cambia los tres datos; el id del gym sale en Supabase → **Table Editor** →
`gimnasios` → columna `id`):

```
curl -X POST https://tu-reference-id.supabase.co/functions/v1/hoja-pagos -H "x-secreto-hoja: el-texto-de-HOJA_SECRETO" -H "content-type: application/json" -d "{\"type\":\"INSERT\",\"record\":{\"gimnasio_id\":\"id-del-gym\"}}"
```

Debe responder `listo:` y cuántos pagos copió (por ejemplo, `listo: 3 copiados`).

**No cambies a mano** en la tabla `pagos` las columnas `hoja_pendiente`, `fila_hoja` ni
`hoja_tomado`: con ellas la función sabe qué falta copiar y en qué fila va cada pago. Tampoco
ordenes, borres ni insertes filas en la hoja: la app recuerda el número de fila de cada pago
para marcarlo como Anulado.
