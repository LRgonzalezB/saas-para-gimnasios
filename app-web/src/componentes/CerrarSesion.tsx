// Botón "Cerrar sesión": sale y va a la pantalla de entrada.

import { useRouter } from 'expo-router';

import { useApp } from '../datos/ContextoApp';
import { Boton } from './Boton';

export function CerrarSesion() {
  const { salir } = useApp();
  const router = useRouter();

  async function cerrar() {
    await salir();
    router.replace('/login');
  }

  return <Boton texto="Cerrar sesión" variante="secundario" onPress={cerrar} />;
}
