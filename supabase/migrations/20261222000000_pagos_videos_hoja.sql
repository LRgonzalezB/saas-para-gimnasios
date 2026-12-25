-- Segunda migración: cada pago queda guardado en la tabla "pagos".
-- Se aplica una sola vez, después de 20261221000000_esquema.sql.
--
-- Error nuevo (además de los del esquema):
--   'pago_no_es_el_ultimo'  ese pago ya no es el último sin anular del cliente

--
-- Formato de rutinas.dias (la columna no cambia): cada día lleva además
-- "dia_semana", de 0 = lunes a 6 = domingo. Por ejemplo:
--   [{ "nombre": "Lunes · Piernas", "dia_semana": 0, "ejercicios": [...] }]


-- =====================================================================
-- TABLA
-- =====================================================================

-- Un pago que anotó el dueño. No se borra: "Deshacer" lo marca como anulado.
create table pagos (
  id             uuid primary key default gen_random_uuid(),
  gimnasio_id    uuid not null references gimnasios (id) on delete cascade,
  cliente_id     uuid not null references clientes (id) on delete cascade,
  monto          numeric not null,       -- la mensualidad del gym al cobrar (S/)
  fecha          date not null,          -- día del pago (Lima)
  vence_antes    date not null,          -- para poder deshacerlo
  vence_despues  date not null,
  anulado        boolean not null default false,
  hoja_pendiente boolean not null default true, -- falta copiarlo en la hoja de Google
  fila_hoja      int,                    -- en qué fila de la hoja quedó
  creado         timestamptz not null default clock_timestamp() -- cuál fue el último
);
create index pagos_gimnasio_fecha on pagos (gimnasio_id, fecha);
create index pagos_cliente on pagos (cliente_id, creado);

-- El dueño ve los pagos de su gym y el super admin todos. Nadie los escribe
-- directo: solo las funciones de abajo.
alter table pagos enable row level security;
create policy "superadmin ve todo" on pagos for select
  using (es_superadmin());
create policy "dueño ve los de su gym" on pagos for select
  using (gimnasio_id = mi_gimnasio_de_dueno());


-- =====================================================================
-- FUNCIONES
-- =====================================================================

-- Marca el pago de un mes. Si ya venció: hoy + 30. Si le quedan días: vence + 30.
-- Guarda el pago y lo devuelve.
create or replace function registrar_pago(p_cliente uuid) returns json
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  cli clientes := cliente_de_mi_gym(p_cliente);
  pago pagos;
  despues date;
begin
  -- Bloquea la ficha: dos cobros a la vez se hacen uno detrás del otro.
  select * into cli from clientes where id = cli.id for update;
  despues := greatest(cli.vence, hoy_lima()) + dias_mensualidad();

  update clientes set vence = despues where id = cli.id;
  insert into pagos (gimnasio_id, cliente_id, monto, fecha, vence_antes, vence_despues)
  select cli.gimnasio_id, cli.id, g.mensualidad, hoy_lima(), cli.vence, despues
  from gimnasios g where g.id = cli.gimnasio_id
  returning * into pago;

  return json_build_object(
    'id', pago.id,
    'cliente_id', pago.cliente_id,
    'nombre_cliente', cli.nombre,
    'monto', pago.monto,
    'fecha', pago.fecha,
    'vence_antes', pago.vence_antes,
    'vence_despues', pago.vence_despues,
    'anulado', pago.anulado
  );
end;
$$;

-- "Deshacer": solo el último pago sin anular del cliente. Devuelve el
-- vencimiento a como estaba y deja el pago marcado como anulado.
create function anular_pago(p_pago uuid) returns void
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  -- Un pago de otro gym (o que no existe) da 'sin_permiso'.
  cli clientes := cliente_de_mi_gym((select cliente_id from pagos where id = p_pago));
  ultimo pagos;
begin
  perform 1 from clientes where id = cli.id for update; -- igual que al cobrar
  select * into ultimo from pagos
  where cliente_id = cli.id and not anulado
  order by creado desc
  limit 1;
  if ultimo.id is distinct from p_pago then
    raise exception 'pago_no_es_el_ultimo';
  end if;

  update clientes set vence = ultimo.vence_antes where id = cli.id;
  update pagos set anulado = true, hoja_pendiente = true where id = p_pago;
end;
$$;

-- Los pagos de mi gym entre dos fechas (incluidas), anulados también.
-- El más nuevo primero.
create function pagos_entre(p_desde date, p_hasta date) returns table (
  id             uuid,
  cliente_id     uuid,
  nombre_cliente text,
  monto          numeric,
  fecha          date,
  vence_antes    date,
  vence_despues  date,
  anulado        boolean
)
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  yo perfiles := exigir_rol('dueno');
begin
  return query
    select p.id, p.cliente_id, c.nombre, p.monto, p.fecha, p.vence_antes, p.vence_despues,
           p.anulado
    from pagos p join clientes c on c.id = p.cliente_id
    where p.gimnasio_id = yo.gimnasio_id and p.fecha between p_desde and p_hasta
    order by p.fecha desc, p.creado desc;
end;
$$;

-- Ya no se cambian vencimientos sin dejar rastro.
drop function fijar_vencimiento(uuid, date);


-- =====================================================================
-- PERMISOS (igual que en el esquema: se cierra todo y se abre lo necesario)
-- =====================================================================

revoke execute on function registrar_pago(uuid), anular_pago(uuid), pagos_entre(date, date)
  from public, anon, authenticated;
grant execute on function registrar_pago(uuid), anular_pago(uuid), pagos_entre(date, date)
  to authenticated;

revoke all on pagos from anon, authenticated, public;
grant select on pagos to authenticated;

-- El dueño ya no cambia "vence" ni "activo" directo por la API (el esquema lo
-- permitía): solo con registrar_pago, anular_pago, dar_de_baja e invitar_cliente.
revoke update (vence, activo) on clientes from authenticated;


-- =====================================================================
-- CÓDIGO QR CORTO
-- =====================================================================

-- El código de la puerta se puede escribir a mano: 8 letras o números sin
-- i, l, o, 0 ni 1. Los gyms que ya existen conservan el suyo.
create function nuevo_codigo_qr() returns text
language plpgsql volatile
set search_path = public, pg_temp
as $$
declare
  letras constant text := 'abcdefghjkmnpqrstuvwxyz23456789'; -- 31
  codigo text := '';
  n int;
begin
  while length(codigo) < 8 loop
    n := get_byte(extensions.gen_random_bytes(1), 0);
    -- 248 = 31 × 8: se descarta el resto para que todas salgan igual de seguido.
    if n < 248 then
      codigo := codigo || substr(letras, n % 31 + 1, 1);
    end if;
  end loop;
  return codigo;
end;
$$;

alter table gimnasios alter column codigo_qr set default nuevo_codigo_qr();

-- Solo se usa como valor por defecto (dentro de crear_gimnasio).
revoke execute on function nuevo_codigo_qr() from public, anon, authenticated;


-- =====================================================================
-- VIDEOS DE LOS EJERCICIOS
-- El video "común" está en ejercicios.video_url y sale en todos los gyms.
-- Un gym puede tener el suyo (con su máquina): ese le gana al común.
--
-- Errores nuevos:
--   'video_invalido'         falta la dirección del video
--   'ejercicio_desconocido'  ese ejercicio no existe
-- =====================================================================

create table videos_gym (
  gimnasio_id  uuid not null references gimnasios (id) on delete cascade,
  ejercicio_id text not null references ejercicios (id) on delete cascade,
  url          text not null,
  primary key (gimnasio_id, ejercicio_id)
);

-- Cada gym (activo) ve solo los suyos. Se escriben solo con poner_video.
alter table videos_gym enable row level security;
create policy "superadmin ve todo" on videos_gym for select
  using (es_superadmin());
create policy "ver los de mi gym" on videos_gym for select
  using (gimnasio_id = mi_gimnasio_activo());

-- Guarda la dirección de un video ya subido. p_gimnasio null = video común.
create function poner_video(p_ejercicio text, p_gimnasio uuid, p_url text) returns void
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
begin
  perform exigir_superadmin();
  if coalesce(trim(p_url), '') = '' then
    raise exception 'video_invalido';
  end if;
  if not exists (select 1 from ejercicios where id = p_ejercicio) then
    raise exception 'ejercicio_desconocido';
  end if;

  if p_gimnasio is null then
    update ejercicios set video_url = p_url where id = p_ejercicio;
  else
    if not exists (select 1 from gimnasios where id = p_gimnasio) then
      raise exception 'sin_permiso';
    end if;
    insert into videos_gym (gimnasio_id, ejercicio_id, url)
    values (p_gimnasio, p_ejercicio, p_url)
    on conflict (gimnasio_id, ejercicio_id) do update set url = excluded.url;
  end if;
end;
$$;

revoke execute on function poner_video(text, uuid, text) from public, anon, authenticated;
grant execute on function poner_video(text, uuid, text) to authenticated;

revoke all on videos_gym from anon, authenticated, public;
grant select on videos_gym to authenticated;

-- ---------- Archivos (Supabase Storage) ----------
-- Bucket público: cualquiera con la dirección puede ver el video.
-- 52428800 = 50 MB. Debe coincidir con config.ts de la app.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', true, 52428800,
        array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Solo el super admin sube, cambia o borra. Storage necesita además "select"
-- para poder cambiar o borrar un archivo.
create policy "videos: superadmin ve" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and es_superadmin());
create policy "videos: superadmin sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and es_superadmin());
create policy "videos: superadmin cambia" on storage.objects for update to authenticated
  using (bucket_id = 'videos' and es_superadmin())
  with check (bucket_id = 'videos' and es_superadmin());
create policy "videos: superadmin borra" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and es_superadmin());


-- =====================================================================
-- HOJA DE GOOGLE SHEETS CON LOS PAGOS
-- Cada pago (y cada "Deshacer") se copia en la hoja de Google de su gym.
-- Lo hace la Edge Function "hoja-pagos" (supabase/functions/hoja-pagos),
-- que llama un Database Webhook de la tabla pagos. Ver
-- app-web/CONFIGURAR-GOOGLE-SHEETS.md.
-- =====================================================================

-- La dirección de la hoja del gym. La pone el super admin; el dueño la lee
-- para el botón "Abrir en Google Sheets". Solo se acepta una de Google Sheets
-- (igual que idDeHoja en fila.ts y en app-web/src/dominio/hoja.ts).
alter table gimnasios add column hoja_url text
  constraint hoja_url_de_google
  check (hoja_url ~ '^https://docs\.google\.com/spreadsheets/d/[A-Za-z0-9_-]+');

-- Cuándo la Edge Function empezó a copiar el pago (null = nadie lo está copiando).
alter table pagos add column hoja_tomado timestamptz;

-- "fila_hoja" es la fila en LA hoja donde se copió. Si cambia la dirección, esos
-- números ya no sirven (se escribiría encima de pagos de otra hoja): todos los
-- pagos del gym quedan pendientes y se copian de nuevo en la hoja nueva.
-- "security definer": el super admin cambia la dirección, pero no escribe pagos.
create function reiniciar_copia_en_hoja() returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  update pagos set fila_hoja = null, hoja_pendiente = true, hoja_tomado = null
  where gimnasio_id = new.id;
  return new;
end;
$$;

create trigger cambio_de_hoja after update of hoja_url on gimnasios
  for each row when (old.hoja_url is distinct from new.hoja_url)
  execute function reiniciar_copia_en_hoja();

revoke execute on function reiniciar_copia_en_hoja() from public, anon, authenticated;

-- listar_gimnasios() ahora también devuelve hoja_url. Cambia lo que devuelve,
-- así que se borra y se vuelve a crear (con sus permisos).
drop function listar_gimnasios();
create function listar_gimnasios() returns table (
  id            uuid,
  nombre        text,
  mensualidad   numeric,
  cuota_saas    numeric,
  pagado_mes_de text,
  pagado_mes    boolean,
  activo        bool,
  equipo        text[],
  codigo_qr     text,
  hoja_url      text
)
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
begin
  perform exigir_superadmin();
  return query
    select g.id, g.nombre, g.mensualidad, g.cuota_saas, g.pagado_mes_de,
           coalesce(g.pagado_mes_de = mes_lima(), false),
           g.activo, g.equipo, g.codigo_qr, g.hoja_url
    from gimnasios g
    order by g.nombre;
end;
$$;

-- Los pagos de un gym que faltan copiar, el más viejo primero y de a 20 como
-- máximo (Google deja unas 60 escrituras por minuto), con el nombre del
-- cliente (nunca el celular). Los deja "tomados" 2 minutos: si llegan dos
-- avisos a la vez, el segundo no copia los mismos pagos. Si la copia falla, la
-- función los suelta (soltar_pagos_hoja); si se corta del todo, a los 2
-- minutos se pueden tomar de nuevo.
create function tomar_pagos_para_hoja(p_gimnasio uuid) returns table (
  id             uuid,
  fila_hoja      int,
  fecha          date,
  nombre_cliente text,
  monto          numeric,
  vence_despues  date,
  anulado        boolean
)
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
begin
  return query
    with tomados as (
      update pagos p set hoja_tomado = clock_timestamp()
      where p.id in (
        select x.id from pagos x
        where x.gimnasio_id = p_gimnasio and x.hoja_pendiente
          and (x.hoja_tomado is null or x.hoja_tomado < clock_timestamp() - interval '2 minutes')
        order by x.creado
        limit 20
        for update skip locked
      )
      returning p.*
    )
    select t.id, t.fila_hoja, t.fecha, c.nombre, t.monto, t.vence_despues, t.anulado
    from tomados t join clientes c on c.id = t.cliente_id
    order by t.creado;
end;
$$;

-- La Edge Function avisa que ya copió el pago en la fila p_fila, tal como
-- estaba (p_anulado). Si mientras tanto lo anularon, queda pendiente para
-- corregir esa misma fila. Si mientras tanto cambiaron la hoja del gym (ya no
-- está "tomado"), no guarda nada: esa fila era de la hoja anterior.
create function terminar_pago_hoja(p_pago uuid, p_fila int, p_anulado boolean) returns void
language sql volatile security definer
set search_path = public, pg_temp
as $$
  update pagos
  set fila_hoja = p_fila,
      hoja_tomado = null,
      hoja_pendiente = (anulado is distinct from p_anulado)
  where id = p_pago and hoja_tomado is not null;
$$;

-- Si Google falla a mitad de un lote, la Edge Function suelta los pagos que
-- tomó y no alcanzó a copiar: así el próximo aviso los vuelve a intentar sin
-- esperar 2 minutos.
create function soltar_pagos_hoja(p_pagos uuid[]) returns void
language sql volatile security definer
set search_path = public, pg_temp
as $$
  update pagos set hoja_tomado = null where id = any(p_pagos);
$$;

-- La dirección de la hoja de mi gym, para el botón "Abrir en Google Sheets".
-- Solo el dueño (el cliente no la necesita), como codigo_qr_de_mi_gym().
create function hoja_de_mi_gym() returns text
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  yo perfiles := exigir_rol('dueno');
begin
  return (select hoja_url from gimnasios where id = yo.gimnasio_id);
end;
$$;

-- Permisos: listar_gimnasios igual que antes. Las de la hoja, solo la
-- service role (la Edge Function); nadie desde la app.
revoke execute on function listar_gimnasios() from public, anon, authenticated;
grant execute on function listar_gimnasios() to authenticated;
revoke execute on function
  tomar_pagos_para_hoja(uuid), terminar_pago_hoja(uuid, int, boolean), soltar_pagos_hoja(uuid[])
  from public, anon, authenticated;
grant execute on function
  tomar_pagos_para_hoja(uuid), terminar_pago_hoja(uuid, int, boolean), soltar_pagos_hoja(uuid[])
  to service_role;
revoke execute on function hoja_de_mi_gym() from public, anon, authenticated;
grant execute on function hoja_de_mi_gym() to authenticated;

-- Nadie lee hoja_url de la tabla con sesión: el dueño usa hoja_de_mi_gym() y
-- el super admin listar_gimnasios(). Solo el super admin la cambia: la regla
-- "superadmin todo" no deja a nadie más.
grant update (hoja_url) on gimnasios to authenticated;
