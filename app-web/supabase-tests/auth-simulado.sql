-- Imitación mínima de lo que Supabase ya trae (auth.users, auth.uid(), el rol
-- "authenticated" y pgcrypto). SOLO para las pruebas con PGlite: en Supabase
-- real esto ya existe y este archivo no se usa.

-- Supabase guarda las extensiones en el esquema "extensions".
-- PGlite sí ofrece pgcrypto, así que codigo_qr usa gen_random_bytes como en Supabase.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- Usuarios de Supabase Auth: aquí solo guardamos id y correo.
create schema auth;
create table auth.users (
  id uuid primary key,
  email text
);

-- El usuario que hace la petición. Las pruebas lo fijan con
-- "set request.jwt.claim.sub = '<uuid>'".
create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

-- Los roles de Supabase: "authenticated" (con sesión) y "anon" (sin sesión).
-- No son superusuarios, así que las reglas por fila (RLS) sí se les aplican.
create role authenticated nologin noinherit;
create role anon nologin noinherit;
-- "service_role": la clave secreta de los servidores (la Edge Function de la
-- hoja). Se salta las reglas por fila, como en Supabase.
create role service_role nologin noinherit bypassrls;

-- Los mismos permisos que Supabase da por defecto: pueden tocar las tablas
-- y funciones de "public", pero RLS decide qué filas.
grant usage on schema public to authenticated, anon, service_role;
grant usage on schema auth to authenticated, anon;
grant usage on schema extensions to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
alter default privileges in schema public grant all on tables to authenticated, anon, service_role;
alter default privileges in schema public grant all on sequences to authenticated, anon, service_role;
alter default privileges in schema public grant all on functions to authenticated, anon, service_role;

-- Supabase Storage: en Supabase real estas tablas ya existen (con más columnas).
create schema storage;
create table storage.buckets (
  id                 text primary key,
  name               text not null,
  public             boolean not null default false,
  file_size_limit    bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id        uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name      text,
  owner     uuid
);
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated, anon;
grant all on storage.buckets, storage.objects to authenticated, anon;
