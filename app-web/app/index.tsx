// Puerta de entrada: manda a cada persona a su pantalla.

import { Redirect } from 'expo-router';

import { Cargando } from '../src/componentes/Cargando';
import { rutaDeSesion, useApp } from '../src/datos/ContextoApp';

export default function Inicio() {
  const { sesion, cargando } = useApp();
  if (cargando) return <Cargando />;
  return <Redirect href={rutaDeSesion(sesion)} />;
}
