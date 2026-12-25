// Lo que todas las pantallas comparten: quién entró, de dónde salen los datos
// (servidor o demo) y las funciones para entrar y salir. Se usa con useApp().

import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';

import { SUPABASE_URL } from '../config';
import { hoyEnLima } from '../dominio/fechas';
import type { FechaISO, Rol, Sesion } from '../dominio/tipos';
import { RepositorioMemoria } from './memoria';
import type { Repositorio } from './repositorio';
import { RepositorioSinServidor } from './sinServidor';
import { crearClienteSupabase, RepositorioSupabase } from './supabase';

type App = {
  repo: Repositorio;
  sesion: Sesion | null;
  cargando: boolean; // true mientras se revisa si ya había entrado
  sinServidor: boolean; // true si faltan los datos de Supabase
  entrar(sesion: Sesion): void;
  salir(): Promise<void>;
  usarDemo(rol: Rol): Promise<void>;
  hoy: () => FechaISO;
};

const Contexto = createContext<App | null>(null);

// A qué pantalla va cada persona.
export function rutaDeSesion(sesion: Sesion | null) {
  if (!sesion) return '/login';
  if (sesion.rol === 'cliente') return '/cliente/inicio';
  return sesion.rol === 'dueno' ? '/dueno' : '/admin';
}

function crearRepositorio(): Repositorio {
  if (!SUPABASE_URL) return new RepositorioSinServidor();
  return new RepositorioSupabase(crearClienteSupabase());
}

type PropsProveedor = {
  repo?: Repositorio;
  hoy?: () => FechaISO; // solo las pruebas lo cambian, para fijar la fecha
  children: ReactNode;
};

export function ProveedorApp({ repo, hoy = hoyEnLima, children }: PropsProveedor) {
  const [principal] = useState<Repositorio>(() => repo ?? crearRepositorio());
  const [actual, setActual] = useState<Repositorio>(principal);
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [cargando, setCargando] = useState(true);

  // Al abrir la app: ¿ya había entrado? Si falla, se le pide entrar otra vez.
  useEffect(() => {
    principal
      .sesionActual()
      .then(setSesion)
      .catch(() => setSesion(null))
      .finally(() => setCargando(false));
  }, [principal]);

  async function salir() {
    // Aunque falle el internet, en este equipo se sale igual.
    await actual.cerrarSesion().catch(() => {});
    setSesion(null);
    setActual(principal);
  }

  // Datos de ejemplo nuevos cada vez.
  async function usarDemo(rol: Rol) {
    const demo = new RepositorioMemoria({ hoy });
    setSesion(await demo.entrarComo(rol));
    setActual(demo);
  }

  const app: App = {
    repo: actual,
    sesion,
    cargando,
    sinServidor: principal instanceof RepositorioSinServidor,
    entrar: setSesion,
    salir,
    usarDemo,
    hoy,
  };
  return <Contexto.Provider value={app}>{children}</Contexto.Provider>;
}

export function useApp(): App {
  const app = useContext(Contexto);
  if (!app) throw new Error('useApp solo funciona dentro de ProveedorApp');
  return app;
}
