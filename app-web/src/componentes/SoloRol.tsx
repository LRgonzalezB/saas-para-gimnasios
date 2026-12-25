// Deja pasar solo a un tipo de usuario; a los demás los manda a /login.

import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';

import { useApp } from '../datos/ContextoApp';
import type { Rol } from '../dominio/tipos';
import { Cargando } from './Cargando';

export function SoloRol({ rol, children }: { rol: Rol; children: ReactNode }) {
  const { sesion, cargando } = useApp();
  if (cargando) return <Cargando />;
  if (sesion?.rol !== rol) return <Redirect href="/login" />;
  return children;
}
