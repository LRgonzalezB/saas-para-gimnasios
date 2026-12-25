// Fondo común de las pantallas: márgenes, desplazamiento y título.
// "barra" es opcional: queda fija abajo y no se mueve al desplazar.
// Sin "titulo", la pantalla pone su propio encabezado.

import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { colores, espacio, letras, tamano } from '../tema';

type Props = { titulo?: string; children: ReactNode; barra?: ReactNode };

export function Pantalla({ titulo, children, barra }: Props) {
  return (
    <View style={estilos.fondo}>
      <ScrollView
        testID="desplazable"
        style={estilos.desplazable}
        contentContainerStyle={estilos.contenido}
        keyboardShouldPersistTaps="handled"
      >
        {titulo && (
          <Text accessibilityRole="header" style={estilos.titulo}>
            {titulo}
          </Text>
        )}
        {children}
      </ScrollView>
      {barra && (
        <View testID="barra-fija" style={estilos.barra}>
          {barra}
        </View>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: colores.fondo },
  desplazable: { flex: 1 },
  contenido: { padding: espacio.grande, gap: espacio.medio },
  barra: {
    padding: espacio.medio,
    gap: espacio.chico,
    borderTopWidth: 1,
    borderColor: colores.linea,
    backgroundColor: colores.fondo,
  },
  titulo: { fontFamily: letras.titulo, fontSize: tamano.titulo, color: colores.tinta },
});
