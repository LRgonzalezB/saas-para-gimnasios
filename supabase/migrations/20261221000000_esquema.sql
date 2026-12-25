-- Esquema de la base de datos de Gym App en Supabase: tablas, reglas por
-- fila (RLS) y las funciones que llama la app. Se aplica una sola vez
-- (supabase db push, o pegándolo en el editor SQL del panel de Supabase).
--
-- Cómo leerlo:
--   1. Ayudas básicas (la fecha de hoy en Lima, días de la mensualidad).
--   2. Tablas, una sección por tabla.
--   3. Ayudas de permisos (quién soy, cuál es mi gym).
--   4. Reglas por fila (RLS), una sección por tabla.
--   5. Funciones que llama la app.
--   6. Permisos (qué tablas y funciones puede usar la app).
--
-- Errores que lanzan las funciones (la app los traduce a mensajes en español):
--   'sin_permiso'      tu rol no puede hacer esto (o el cliente fue dado de baja)
--   'suspendido'       tu gym está suspendido
--   'celular_invalido' el celular no tiene 9 dígitos empezando por 9
--   'celular_en_uso'   ese celular ya tiene una cuenta
--   'codigo_invalido'  el código de invitación no existe, ya se usó o es de otro celular
--   'desconocido'      la rutina no existe
--
-- El super admin (F) se crea a mano: primero el usuario en Authentication y
-- después, en el editor SQL:
--   insert into perfiles (id, rol, nombre) values ('<id del usuario>', 'superadmin', 'F');

-- Correo sintético: cada usuario entra con <celular>@usuarios.gymapp.local.
-- Si cambias este dominio, cámbialo también en la app (src/config.ts).

-- Supabase ya trae pgcrypto en el esquema "extensions"; esto no hace nada si ya está.
create extension if not exists pgcrypto with schema extensions;


-- =====================================================================
-- 1. AYUDAS BÁSICAS
-- =====================================================================

-- "Hoy" siempre es la fecha de Perú, no la del servidor (que está en UTC).
create function hoy_lima() returns date
language sql stable
set search_path = public, pg_temp
as $$
  select (now() at time zone 'America/Lima')::date
$$;

-- El mes de hoy en Perú, como 'YYYY-MM'. Un gym está "pagado" si
-- gimnasios.pagado_mes_de es este mes: al empezar otro mes vuelve solo a "debe".
create function mes_lima() returns text
language sql stable
set search_path = public, pg_temp
as $$
  select to_char(now() at time zone 'America/Lima', 'YYYY-MM')
$$;

-- Días que da cada pago. Debe ser igual a DIAS_MENSUALIDAD en app-web/src/config.ts.
create function dias_mensualidad() returns int
language sql immutable
set search_path = public, pg_temp
as $$
  select 30
$$;


-- =====================================================================
-- 2. TABLAS
-- =====================================================================

-- ---------- gimnasios ----------
-- Un gym que paga el servicio. "codigo_qr" va dentro del QR de la entrada.
create table gimnasios (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  mensualidad numeric not null,          -- lo que paga cada cliente al gym (S/)
  cuota_saas  numeric not null,          -- lo que el gym le paga a F (S/)
  pagado_mes_de text,                     -- último mes que pagó a F, 'YYYY-MM' (null = nunca)
  activo      bool not null default true, -- false = suspendido
  equipo      text[] not null default '{}',
  codigo_qr   text not null unique default encode(extensions.gen_random_bytes(9), 'hex')
);

-- ---------- ejercicios (catálogo) ----------
-- Lo carga F (ver supabase/seed.sql). Todos los gyms ven el mismo.
create table ejercicios (
  id        text primary key,            -- por ejemplo 'sentadilla'
  nombre    text not null,
  pasos     text[] not null default '{}',
  video_url text                         -- vacío si no hay video
);

-- ---------- rutinas (catálogo) ----------
-- "dias" es una lista: [{ "nombre": "Lunes · Piernas",
--   "ejercicios": [{ "ejercicio_id": "sentadilla", "series": "4 × 10" }] }]
create table rutinas (
  id         text primary key,
  nombre     text not null,
  objetivo   text not null,
  nivel      text not null,
  entrenador text not null,
  equipo     text[] not null default '{}',
  dias       jsonb not null default '[]'
);

-- ---------- clientes ----------
-- Las personas que van al gym. "vence" es el último día que pueden entrar.
create table clientes (
  id          uuid primary key default gen_random_uuid(),
  gimnasio_id uuid not null references gimnasios (id) on delete cascade,
  nombre      text not null,
  celular     text not null,
  vence       date not null default hoy_lima(),
  rutina_id   text references rutinas (id) on delete set null,
  activo      boolean not null default true -- false = el dueño lo dio de baja
);
create index clientes_gimnasio on clientes (gimnasio_id);

-- ---------- perfiles ----------
-- Una fila por cada usuario de Supabase Auth: dice su rol y su gym.
-- El dueño tiene gimnasio_id; el cliente tiene gimnasio_id y cliente_id.
create table perfiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  rol         text not null check (rol in ('cliente', 'dueno', 'superadmin')),
  nombre      text not null,
  gimnasio_id uuid references gimnasios (id) on delete cascade,
  cliente_id  uuid references clientes (id) on delete cascade
);

-- ---------- invitaciones ----------
-- El código de 6 letras que se manda por WhatsApp para crear la cuenta.
-- "nombre" es el nombre que escribió el dueño al invitar a un cliente.
create table invitaciones (
  codigo      text primary key,
  celular     text not null,
  rol         text not null check (rol in ('cliente', 'dueno')),
  gimnasio_id uuid not null references gimnasios (id) on delete cascade,
  cliente_id  uuid references clientes (id) on delete cascade, -- si ya existe el cliente
  nombre      text,
  usada       bool not null default false
);

-- ---------- asistencias ----------
-- Un día que el cliente entró. La llave (cliente_id, fecha) impide contar
-- dos veces el mismo día.
create table asistencias (
  cliente_id uuid not null references clientes (id) on delete cascade,
  fecha      date not null default hoy_lima(),
  primary key (cliente_id, fecha)
);

-- ---------- progreso ----------
-- Peso y repeticiones que el cliente anota en un ejercicio.
create table progreso (
  id           uuid primary key default gen_random_uuid(),
  cliente_id   uuid not null references clientes (id) on delete cascade,
  ejercicio_id text not null references ejercicios (id),
  -- Peso de 0 o más. Comparar con 'Infinity' también rechaza 'NaN',
  -- porque Postgres pone NaN por encima de todos los números.
  peso_kg      numeric not null check (peso_kg >= 0 and peso_kg < 'Infinity'),
  reps         int not null check (reps >= 1),
  fecha        date not null default hoy_lima(),
  -- Momento exacto: ordena los registros anotados el mismo día.
  creado_en    timestamptz not null default now()
);
create index progreso_cliente on progreso (cliente_id);


-- =====================================================================
-- 3. AYUDAS DE PERMISOS
-- Son "security definer" para poder leer "perfiles" desde las reglas sin
-- caer en un bucle de reglas. Solo devuelven datos de quien pregunta.
-- =====================================================================

-- Mi perfil (vacío si no he entrado o no tengo perfil).
create function mi_perfil() returns perfiles
language sql stable security definer
set search_path = public, pg_temp
as $$
  select * from perfiles where id = auth.uid()
$$;

create function es_superadmin() returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol = 'superadmin')
$$;

-- Mi gym, pero solo si está activo (si está suspendido devuelve null).
create function mi_gimnasio_activo() returns uuid
language sql stable security definer
set search_path = public, pg_temp
as $$
  select g.id
  from perfiles p join gimnasios g on g.id = p.gimnasio_id
  where p.id = auth.uid() and g.activo
$$;

-- Mi gym si soy su dueño y está activo.
create function mi_gimnasio_de_dueno() returns uuid
language sql stable security definer
set search_path = public, pg_temp
as $$
  select mi_gimnasio_activo() where (mi_perfil()).rol = 'dueno'
$$;

-- Mi ficha de cliente si mi gym está activo.
create function mi_cliente_activo() returns uuid
language sql stable security definer
set search_path = public, pg_temp
as $$
  select p.cliente_id
  from perfiles p
  where p.id = auth.uid() and p.rol = 'cliente' and mi_gimnasio_activo() is not null
$$;

-- Para las funciones de dueño y cliente: devuelve mi perfil o lanza
-- 'sin_permiso' (otro rol) o 'suspendido' (gym no activo).
create function exigir_rol(p_rol text) returns perfiles
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  yo perfiles := mi_perfil();
begin
  if yo.id is null or yo.rol <> p_rol then
    raise exception 'sin_permiso';
  end if;
  if mi_gimnasio_activo() is null then
    raise exception 'suspendido';
  end if;
  return yo;
end;
$$;

create function exigir_superadmin() returns void
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
begin
  if not es_superadmin() then
    raise exception 'sin_permiso';
  end if;
end;
$$;


-- =====================================================================
-- 4. REGLAS POR FILA (RLS)
-- Con RLS activado, nadie ve ni cambia filas salvo lo que diga una regla.
-- Las funciones de la sección 5 saltan estas reglas, pero revisan el rol
-- ellas mismas.
-- =====================================================================

-- ---------- gimnasios ----------
-- Super admin: todo. Dueño y cliente: ver su gym, aunque esté suspendido,
-- para que la app pueda mostrar la pantalla de "servicio suspendido".
-- Nadie más puede cambiar un gym.
alter table gimnasios enable row level security;
create policy "superadmin todo" on gimnasios for all
  using (es_superadmin()) with check (es_superadmin());
create policy "ver mi gym" on gimnasios for select
  using (id = (mi_perfil()).gimnasio_id);
-- Además, por columnas (ver sección 6): con sesión solo se leen id, nombre,
-- mensualidad, activo y equipo. Así el cliente no ve "codigo_qr" (podría
-- marcar entrada desde su casa) ni "cuota_saas". El dueño saca el QR con
-- codigo_qr_de_mi_gym() y el super admin ve todo con listar_gimnasios().

-- ---------- ejercicios ----------
-- Lo ven el super admin y los usuarios de un gym activo.
alter table ejercicios enable row level security;
create policy "superadmin todo" on ejercicios for all
  using (es_superadmin()) with check (es_superadmin());
create policy "ver catálogo" on ejercicios for select
  using (mi_gimnasio_activo() is not null);

-- ---------- rutinas ----------
alter table rutinas enable row level security;
create policy "superadmin todo" on rutinas for all
  using (es_superadmin()) with check (es_superadmin());
create policy "ver catálogo" on rutinas for select
  using (mi_gimnasio_activo() is not null);

-- ---------- clientes ----------
-- Dueño: ver y cambiar los clientes de su gym. Cliente: ver solo su fila
-- (no puede cambiar su "vence"; la rutina la elige con elegir_rutina).
alter table clientes enable row level security;
create policy "superadmin todo" on clientes for all
  using (es_superadmin()) with check (es_superadmin());
create policy "dueño ve sus clientes" on clientes for select
  using (gimnasio_id = mi_gimnasio_de_dueno());
create policy "dueño cambia sus clientes" on clientes for update
  using (gimnasio_id = mi_gimnasio_de_dueno())
  with check (gimnasio_id = mi_gimnasio_de_dueno());
create policy "cliente ve su fila" on clientes for select
  using (id = mi_cliente_activo());

-- ---------- perfiles ----------
-- Cada uno ve su perfil. Se crean solo con canjear_invitacion.
alter table perfiles enable row level security;
create policy "superadmin todo" on perfiles for all
  using (es_superadmin()) with check (es_superadmin());
create policy "ver mi perfil" on perfiles for select
  using (id = auth.uid());

-- ---------- invitaciones ----------
-- El dueño ve las invitaciones de su gym. Se crean solo con funciones.
alter table invitaciones enable row level security;
create policy "superadmin todo" on invitaciones for all
  using (es_superadmin()) with check (es_superadmin());
create policy "dueño ve sus invitaciones" on invitaciones for select
  using (gimnasio_id = mi_gimnasio_de_dueno());

-- ---------- asistencias ----------
-- Se anotan solo con registrar_entrada.
alter table asistencias enable row level security;
create policy "superadmin todo" on asistencias for all
  using (es_superadmin()) with check (es_superadmin());
create policy "dueño ve las de su gym" on asistencias for select
  using (exists (
    select 1 from clientes c
    where c.id = cliente_id and c.gimnasio_id = mi_gimnasio_de_dueno()
  ));
create policy "cliente ve las suyas" on asistencias for select
  using (cliente_id = mi_cliente_activo());

-- ---------- progreso ----------
-- El cliente ve y anota su propio progreso, siempre con la fecha de hoy.
alter table progreso enable row level security;
create policy "superadmin todo" on progreso for all
  using (es_superadmin()) with check (es_superadmin());
create policy "cliente ve el suyo" on progreso for select
  using (cliente_id = mi_cliente_activo());
create policy "cliente anota el suyo" on progreso for insert
  with check (cliente_id = mi_cliente_activo() and fecha = hoy_lima());


-- =====================================================================
-- 5. FUNCIONES QUE LLAMA LA APP
-- "security definer" = corren con permisos de administrador, por eso cada
-- una revisa primero quién la llama.
-- =====================================================================

-- ---------- Ayudas para invitaciones ----------

-- Código de 6 caracteres sin I, O, 0 ni 1 (se confunden al escribirlos).
-- Si por casualidad ya existe, genera otro.
create function generar_codigo_invitacion() returns text
language plpgsql volatile
set search_path = public, pg_temp
as $$
declare
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  nuevo text;
begin
  loop
    nuevo := '';
    for i in 1..6 loop
      -- Un byte al azar (0 a 255) entre 32 letras: cada letra sale igual de seguido.
      nuevo := nuevo || substr(letras, 1 + get_byte(extensions.gen_random_bytes(1), 0) % 32, 1);
    end loop;
    exit when not exists (select 1 from invitaciones where codigo = nuevo);
  end loop;
  return nuevo;
end;
$$;

-- Revisa que el celular tenga 9 dígitos empezando por 9 y que no tenga cuenta.
-- (La app ya quita el +51, los espacios y los guiones antes de llamar.)
create function revisar_celular_libre(p_celular text) returns void
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
begin
  if p_celular is null or p_celular !~ '^9[0-9]{8}$' then
    raise exception 'celular_invalido';
  end if;
  -- Mismo criterio que canjear_invitacion: el correo sintético exacto (en minúsculas).
  if exists (select 1 from auth.users where lower(email) = p_celular || '@usuarios.gymapp.local') then
    raise exception 'celular_en_uso';
  end if;
end;
$$;

-- ---------- canjear_invitacion ----------
-- La persona ya creó su usuario (correo = celular@usuarios.gymapp.local) y
-- escribe el código. Si es un cliente, usa la ficha que se creó al invitarlo
-- (si por algo no la hay, la crea con vence = hoy).
create function canjear_invitacion(p_codigo text, p_nombre text) returns perfiles
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  mi_correo text;
  inv invitaciones;
  nombre_final text;
  nuevo_cliente uuid;
  perfil perfiles;
begin
  select lower(email) into mi_correo from auth.users where id = auth.uid();
  if mi_correo is null then
    raise exception 'sin_permiso';
  end if;
  if exists (select 1 from perfiles where id = auth.uid()) then
    raise exception 'celular_en_uso';
  end if;

  select * into inv from invitaciones
  -- Solo vale si mi correo es EXACTAMENTE el sintético del celular invitado
  -- (por ejemplo, 987654321@otro-dominio.com no sirve).
  where codigo = upper(trim(p_codigo))
    and celular || '@usuarios.gymapp.local' = mi_correo
    and not usada
  for update;
  if inv.codigo is null then
    raise exception 'codigo_invalido';
  end if;

  -- Si la persona no escribe su nombre, queda el que puso el dueño.
  nombre_final := coalesce(nullif(trim(p_nombre), ''), inv.nombre, '');
  nuevo_cliente := inv.cliente_id;
  if inv.rol = 'cliente' and nuevo_cliente is null then
    insert into clientes (gimnasio_id, nombre, celular, vence)
    values (inv.gimnasio_id, nombre_final, inv.celular, hoy_lima())
    returning id into nuevo_cliente;
  end if;

  update invitaciones set usada = true where codigo = inv.codigo;

  insert into perfiles (id, rol, nombre, gimnasio_id, cliente_id)
  values (auth.uid(), inv.rol, nombre_final, inv.gimnasio_id, nuevo_cliente)
  returning * into perfil;
  return perfil;
end;
$$;

-- ---------- Funciones del dueño ----------

-- Busca un cliente de MI gym; si es de otro gym, 'sin_permiso'.
create function cliente_de_mi_gym(p_cliente uuid) returns clientes
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  yo perfiles := exigir_rol('dueno');
  cli clientes;
begin
  select * into cli from clientes where id = p_cliente and gimnasio_id = yo.gimnasio_id;
  if cli.id is null then
    raise exception 'sin_permiso';
  end if;
  return cli;
end;
$$;

-- Marca el pago de un mes. Si ya venció: hoy + 30. Si le quedan días: vence + 30.
-- Devuelve {antes, despues} para poder deshacerlo.
create function registrar_pago(p_cliente uuid) returns json
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  cli clientes := cliente_de_mi_gym(p_cliente);
  despues date := greatest(cli.vence, hoy_lima()) + dias_mensualidad();
begin
  update clientes set vence = despues where id = cli.id;
  return json_build_object('antes', cli.vence, 'despues', despues);
end;
$$;

-- Pone una fecha de vencimiento (sirve para "deshacer" un pago).
create function fijar_vencimiento(p_cliente uuid, p_fecha date) returns void
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  cli clientes := cliente_de_mi_gym(p_cliente);
begin
  update clientes set vence = p_fecha where id = cli.id;
end;
$$;

-- Crea la invitación para un cliente y devuelve el código. La ficha del
-- cliente (vence = hoy) se crea YA, para que salga en Pagos antes de que
-- cree su cuenta. Si ese celular ya tenía ficha en mi gym, se usa esa.
create function invitar_cliente(p_nombre text, p_celular text) returns text
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  yo perfiles := exigir_rol('dueno');
  nombre_limpio text := trim(p_nombre);
  ficha uuid;
  codigo_nuevo text;
begin
  perform revisar_celular_libre(p_celular);

  select id into ficha from clientes
  where gimnasio_id = yo.gimnasio_id and celular = p_celular
  limit 1;
  if ficha is null then
    insert into clientes (gimnasio_id, nombre, celular, vence)
    values (yo.gimnasio_id, nombre_limpio, p_celular, hoy_lima())
    returning id into ficha;
  else
    update clientes set activo = true where id = ficha; -- si estaba dado de baja, vuelve
  end if;

  codigo_nuevo := generar_codigo_invitacion();
  insert into invitaciones (codigo, celular, rol, gimnasio_id, cliente_id, nombre)
  values (codigo_nuevo, p_celular, 'cliente', yo.gimnasio_id, ficha, nombre_limpio);
  return codigo_nuevo;
end;
$$;

-- El cliente se fue: deja de salir en la lista y ya no puede marcar entrada.
create function dar_de_baja(p_cliente uuid) returns void
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  cli clientes := cliente_de_mi_gym(p_cliente);
begin
  update clientes set activo = false where id = cli.id;
end;
$$;

-- ---------- Funciones del cliente ----------

-- El cliente escanea el QR de la entrada (la app le pasa solo el código,
-- sin "gymapp:entrada:"). Solo suma una asistencia por día.
create function registrar_entrada(p_codigo_qr text) returns json
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  yo perfiles := exigir_rol('cliente');
  cli clientes;
  quedan int;
  nuevas int;
  del_mes int;
begin
  if coalesce(p_codigo_qr, '') = '' then
    return json_build_object('ok', false, 'motivo', 'qr_invalido');
  end if;
  select * into cli from clientes where id = yo.cliente_id;
  -- Dado de baja por el dueño: ya no entra.
  if not cli.activo then
    raise exception 'sin_permiso';
  end if;
  if not exists (select 1 from gimnasios where id = yo.gimnasio_id and codigo_qr = p_codigo_qr) then
    return json_build_object('ok', false, 'motivo', 'otro_gym');
  end if;

  quedan := cli.vence - hoy_lima();
  if quedan < 0 then
    return json_build_object('ok', false, 'motivo', 'vencida', 'nombre', cli.nombre, 'vence', cli.vence);
  end if;

  insert into asistencias (cliente_id, fecha) values (cli.id, hoy_lima())
  on conflict do nothing;
  get diagnostics nuevas = row_count;

  select count(*) into del_mes from asistencias
  where cliente_id = cli.id
    and date_trunc('month', fecha) = date_trunc('month', hoy_lima());

  return json_build_object(
    'ok', true,
    'nombre', cli.nombre,
    'dias_restantes', quedan,
    'nueva', nuevas = 1,
    'asistencias_mes', del_mes
  );
end;
$$;

-- El cliente elige su rutina (no puede cambiar nada más de su ficha).
create function elegir_rutina(p_rutina text) returns void
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  yo perfiles := exigir_rol('cliente');
begin
  if not exists (select 1 from rutinas where id = p_rutina) then
    raise exception 'desconocido';
  end if;
  update clientes set rutina_id = p_rutina where id = yo.cliente_id;
end;
$$;

-- ---------- Funciones del super admin ----------

-- Crea un gym y la invitación para su dueño. Revisa el celular antes de
-- crear nada, para no dejar un gym sin dueño.
create function crear_gimnasio(
  p_nombre text,
  p_mensualidad numeric,
  p_cuota numeric,
  p_celular text
) returns json
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  gym_nuevo uuid;
  codigo_nuevo text;
begin
  perform exigir_superadmin();
  perform revisar_celular_libre(p_celular);

  insert into gimnasios (nombre, mensualidad, cuota_saas)
  values (trim(p_nombre), p_mensualidad, p_cuota)
  returning id into gym_nuevo;

  codigo_nuevo := generar_codigo_invitacion();
  insert into invitaciones (codigo, celular, rol, gimnasio_id)
  values (codigo_nuevo, p_celular, 'dueno', gym_nuevo);

  return json_build_object('gimnasio_id', gym_nuevo, 'codigo', codigo_nuevo);
end;
$$;


-- Todos los gyms con todas sus columnas (código QR y cuota incluidos), más
-- "pagado_mes": true si pagó este mes (hora de Lima).
create function listar_gimnasios() returns table (
  id            uuid,
  nombre        text,
  mensualidad   numeric,
  cuota_saas    numeric,
  pagado_mes_de text,
  pagado_mes    boolean,
  activo        bool,
  equipo        text[],
  codigo_qr     text
)
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
begin
  perform exigir_superadmin();
  return query
    select g.id, g.nombre, g.mensualidad, g.cuota_saas, g.pagado_mes_de,
           coalesce(g.pagado_mes_de = mes_lima(), false),
           g.activo, g.equipo, g.codigo_qr
    from gimnasios g
    order by g.nombre;
end;
$$;

-- ---------- Más funciones del dueño ----------

-- El código que va dentro del QR de la entrada de mi gym (solo el dueño).
create function codigo_qr_de_mi_gym() returns text
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  yo perfiles := exigir_rol('dueno');
begin
  return (select codigo_qr from gimnasios where id = yo.gimnasio_id);
end;
$$;


-- =====================================================================
-- 6. PERMISOS
-- Supabase deja llamar cualquier función de "public" y usar cualquier
-- tabla desde la app. Aquí se cierra todo y se abre solo lo necesario.
-- =====================================================================

-- ---------- Funciones ----------
-- Primero nadie puede llamarlas (ni sin sesión, ni con sesión)...
revoke execute on function
  hoy_lima(), mes_lima(), dias_mensualidad(),
  mi_perfil(), es_superadmin(), mi_gimnasio_activo(), mi_gimnasio_de_dueno(),
  mi_cliente_activo(), exigir_rol(text), exigir_superadmin(),
  generar_codigo_invitacion(), revisar_celular_libre(text),
  canjear_invitacion(text, text), cliente_de_mi_gym(uuid),
  registrar_pago(uuid), fijar_vencimiento(uuid, date), invitar_cliente(text, text),
  dar_de_baja(uuid),
  registrar_entrada(text), elegir_rutina(text), crear_gimnasio(text, numeric, numeric, text),
  listar_gimnasios(), codigo_qr_de_mi_gym()
from public, anon, authenticated;

-- ...y después, con sesión, solo las que usa la app o las reglas por fila.
-- Las que no están aquí (exigir_rol, revisar_celular_libre, etc.) solo las
-- usan las funciones de arriba, que corren como administrador.
grant execute on function
  -- las usan las reglas por fila y los valores por defecto de las tablas
  hoy_lima(), mi_perfil(), es_superadmin(), mi_gimnasio_activo(),
  mi_gimnasio_de_dueno(), mi_cliente_activo(),
  -- las llama la app
  canjear_invitacion(text, text),
  registrar_pago(uuid), fijar_vencimiento(uuid, date), invitar_cliente(text, text),
  dar_de_baja(uuid), codigo_qr_de_mi_gym(),
  registrar_entrada(text), elegir_rutina(text),
  crear_gimnasio(text, numeric, numeric, text), listar_gimnasios()
to authenticated;

-- ---------- Tablas ----------
-- Primero nadie toca ninguna tabla (ni sin sesión, ni con sesión). Esto
-- también quita "truncate", que vaciaría una tabla saltándose las reglas.
revoke all on all tables in schema public from anon, authenticated;

-- ...y después, con sesión, solo lo que usa la app. Las reglas por fila
-- (sección 4) siguen decidiendo QUÉ filas ve o cambia cada uno.
grant select on ejercicios, rutinas, clientes, perfiles, invitaciones, asistencias, progreso
  to authenticated;
-- gimnasios: solo estas columnas (sin codigo_qr, cuota_saas ni pagado_mes_de).
grant select (id, nombre, mensualidad, activo, equipo) on gimnasios to authenticated;
-- El super admin marca pagado, suspende y cambia el equipo (la regla
-- "superadmin todo" no deja a nadie más). Crear un gym va por crear_gimnasio().
grant update (pagado_mes_de, activo, equipo) on gimnasios to authenticated;
-- El dueño puede cambiar el vencimiento y "activo" de SUS clientes (regla
-- "dueño cambia sus clientes"). La app usa las funciones de la sección 5.
grant update (vence, activo) on clientes to authenticated;
-- El cliente anota su progreso (regla "cliente anota el suyo").
grant insert on progreso to authenticated;
