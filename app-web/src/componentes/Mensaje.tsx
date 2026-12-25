// Aviso corto para la persona: un error, que algo salió bien o un dato ("info").

import { StyleSheet, Text } from 'react-native';

import { colores, espacio, letras, radio, tamano } from '../tema';

export function Mensaje({ tipo, texto }: { tipo: 'error' | 'ok' | 'info'; texto: string }) {
  return (
    <Text accessibilityRole="alert" style={[estilos.texto, estilos[tipo]]}>
      {texto}
    </Text>
  );
}

const estilos = StyleSheet.create({
  texto: { fontFamily: letras.fuerte, fontSize: tamano.normal },
  error: { color: colores.mal },
  ok: { color: colores.ok },
  info: {
    color: colores.suave,
    backgroundColor: colores.panel,
    padding: espacio.medio,
    borderRadius: radio.boton,
  },
});
