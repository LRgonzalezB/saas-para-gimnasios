// Botón pequeño para elegir una opción entre varias (filtros).

import { Pressable, StyleSheet, Text } from 'react-native';

import { colores, espacio, letras, radio, tamano } from '../tema';

export function Chip({ texto, activo, onPress }: { texto: string; activo: boolean; onPress(): void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: activo }}
      aria-pressed={activo}
      onPress={onPress}
      style={[estilos.chip, activo && estilos.activo]}
    >
      <Text style={[estilos.texto, activo && estilos.textoActivo]}>{texto}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  chip: {
    minHeight: 46,
    minWidth: 44,
    paddingHorizontal: espacio.medio,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radio.boton,
    borderWidth: 2,
    borderColor: colores.linea,
  },
  activo: { borderColor: colores.tinta, backgroundColor: colores.tinta },
  texto: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  textoActivo: { color: colores.fondo },
});
