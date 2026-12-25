// Aviso cuando el gimnasio tiene el servicio suspendido. "Reintentar" vuelve
// a la entrada (por si ya lo reactivaron); "Cerrar sesión" sale.

import { useRouter } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Boton } from '../componentes/Boton';
import { Pantalla } from '../componentes/Pantalla';
import { useApp } from '../datos/ContextoApp';
import { colores, letras, tamano } from '../tema';

export default function Suspendido() {
  const { salir } = useApp();
  const router = useRouter();

  async function cerrar() {
    await salir();
    router.replace('/login');
  }

  return (
    <Pantalla titulo="Servicio suspendido">
      <Text style={estilos.texto}>
        Tu gimnasio tiene el servicio suspendido. Consulta en recepción.
      </Text>
      <Boton texto="Reintentar" onPress={() => router.replace('/')} />
      <Boton texto="Cerrar sesión" variante="secundario" onPress={cerrar} />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  texto: { fontFamily: letras.normal, fontSize: tamano.normal, color: colores.suave },
});
