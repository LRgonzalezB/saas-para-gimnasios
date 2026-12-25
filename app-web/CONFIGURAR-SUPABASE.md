# Configurar Supabase (el servidor)

Supabase guarda las cuentas y los datos. Se hace una sola vez. Los nombres de los menús
pueden cambiar un poco con el tiempo.

## 1. Crear el proyecto

1. Entra a <https://supabase.com> y crea una cuenta gratis.
2. **New project**. Ponle un nombre, una contraseña de base de datos (guárdala) y la región
   más cercana (South America).
3. Espera a que termine de crearse.

En el plan gratis, si pasa una semana sin uso el proyecto se pausa; se reactiva con un botón.

## 2. Crear las tablas

La carpeta `supabase/` está en la **raíz del repositorio** (al lado de `app-web/`, no dentro).

1. Menú **SQL Editor** → **New query**.
2. Abre `supabase/migrations/20261221000000_esquema.sql`, copia **todo**, pégalo y pulsa **Run**.
3. Otra consulta nueva: lo mismo con `supabase/migrations/20261222000000_pagos_videos_hoja.sql`.
4. Otra consulta nueva: copia todo `supabase/seed.sql`, pégalo y **Run**
   (carga los 11 ejercicios y las 4 rutinas).

Los dos archivos de `migrations/` se ejecutan **una sola vez**, en ese orden. Si los repites saldrá
"already exists".

El segundo archivo guarda cada pago, los videos de los ejercicios y lo que necesita la hoja de
Google con los pagos (columna `hoja_url` de `gimnasios`).

## 3. Apagar "Confirm email" (muy importante)

1. **Authentication** → **Providers** (o **Sign In / Providers**) → **Email**.
2. Apaga **Confirm email** y guarda.
3. Deja encendido **Allow new users to sign up**.

Si queda encendido, **las invitaciones no funcionan**: la app usa correos inventados
(`987654321@usuarios.gymapp.local`) que nunca reciben nada.

## 4. Conectar la web

1. En Supabase: **Project Settings** → **API** (o **API Keys** y **Data API**).
2. Copia la **Project URL** y la clave **anon** (o **publishable**).
3. En `app-web/`, copia el archivo `.env.example` y llama a la copia `.env`. Rellénalo:

```
EXPO_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu-clave-anon
EXPO_PUBLIC_URL_APP=https://lrgonzalezb.github.io/saas-para-gimnasios
```

**Nunca** uses la clave `service_role` ni `secret`: daría acceso total a cualquiera.

Para la web publicada, pon la URL y la clave como secretos en GitHub
(ver "Publicar en internet" en [GUIA.md](GUIA.md)).

## 5. Crear tu cuenta de super admin

No se puede desde la app (no hay quién te dé un código), así que se hace a mano.

1. **Authentication** → **Users** → **Add user** → **Create new user**.
2. Email: tu celular de 9 dígitos + `@usuarios.gymapp.local`
   (ejemplo: `987654321@usuarios.gymapp.local`).
3. Pon una contraseña buena, marca **Auto Confirm User** y crea.
4. **SQL Editor**, cambia el celular y tu nombre, y **Run**:

```sql
insert into perfiles (id, rol, nombre)
select id, 'superadmin', 'F' from auth.users
where email = '987654321@usuarios.gymapp.local'
returning rol, nombre;
```

Debajo debe aparecer **una fila** con `superadmin`. Si no aparece ninguna, el correo no coincide.

## 6. Prueba rápida (hazla antes de mostrarla)

Abre la web conectada (`npx expo start --web` o la publicada).

1. Entra con tu celular y contraseña. Debes ver **Gimnasios**.
2. **Nuevo gimnasio**: nombre "Prueba", mensualidad, cuota y un celular para el dueño
   (no el tuyo). Copia el código.
3. Abre una **ventana privada** → **Tengo un código** → código, ese celular, una contraseña.
   Debes ver **Pagos**.
4. Ahí: **Nuevo cliente** con otro celular. Copia el código.
5. Abre **QR de la entrada** y copia el código escrito debajo.
6. **Cierra la ventana privada**, abre una nueva → **Tengo un código** como cliente.
7. Pestaña **Entrada**: escribe el código del QR (o escanéalo). Debe dejarte entrar.

Si el paso 3 falla con "No se pudo crear la cuenta", revisa la sección 3 (Confirm email).
Si probaste con **Confirm email** encendido, quedó un usuario sin confirmar: después de apagarlo,
bórralo en **Authentication** → **Users** (el del celular que usaste) y vuelve a intentar.

Para borrar la prueba: en SQL Editor `delete from gimnasios where nombre = 'Prueba';`
y luego borra los dos usuarios de prueba en **Authentication** → **Users**.

## Alguien se quedó a medias

A veces se crea el usuario pero el código falla. Normalmente basta con volver a
"Tengo un código" con **la misma contraseña** y el código correcto.

Si no la recuerda, o el dueño ve "Ese celular ya tiene una cuenta":

1. Comprueba que de verdad está a medias (cambia el celular):

```sql
select u.email, p.rol from auth.users u
left join perfiles p on p.id = u.id
where u.email = '987654321@usuarios.gymapp.local';
```

2. Si `rol` sale **vacío**: **Authentication** → **Users**, busca el celular → menú `⋯` →
   **Delete user**. El dueño ya puede invitarlo otra vez.
3. Si `rol` **tiene algo**, su cuenta está completa: no la borres (se perdería su acceso y,
   al invitarlo de nuevo, quedaría repetido en la lista).

## Videos de los ejercicios

La migración `20261222000000_pagos_videos_hoja.sql` ya crea el lugar para guardarlos (bucket
`videos`, público, hasta 50 MB, solo video). No hay que crear nada a mano: los subes desde la
app, como super admin, en **Gimnasios** → **Subir videos** (ver "Videos de los ejercicios" en
[GUIA.md](GUIA.md)).

## Hoja de Google con los pagos (opcional)

Para que cada pago se copie en una hoja de Google Sheets del gym, sigue
[CONFIGURAR-GOOGLE-SHEETS.md](CONFIGURAR-GOOGLE-SHEETS.md) **después** de la sección 2.
Ahí se usan la service role de Supabase y una clave de Google, pero **solo dentro de
Supabase** (en sus secretos): nunca en `.env`, en `.env.example` ni en GitHub.

## Si más adelante agregas tablas o funciones

Supabase abre por defecto lo nuevo a la app. El archivo inicial lo cierra todo y abre solo lo
necesario, pero **solo para lo que existía entonces**. No edites ese archivo: crea uno nuevo en
`supabase/migrations/`, pégalo en SQL Editor y termínalo siempre así:

```sql
-- Tabla nueva
alter table mi_tabla enable row level security;
revoke all on table mi_tabla from anon, authenticated;
grant select on table mi_tabla to authenticated; -- solo lo que la app use
-- ...y una regla (create policy) que diga qué filas ve cada uno.

-- Función nueva
revoke execute on function mi_funcion() from public, anon, authenticated;
grant execute on function mi_funcion() to authenticated;
```

Si la función es `security definer`, debe revisar dentro quién la llama
(mira `exigir_rol` en el archivo inicial).
