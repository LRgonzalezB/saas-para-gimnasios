// Botón de la app. "principal" es azul; "secundario" es blanco con borde.

import { Pressable, StyleSheet, Text } from 'react-native';

import { altoBoton, colores, espacio, letras, radio, tamano } from '../tema';

type Props = {
  texto: string;
  onPress: () => void;
  variante?: 'principal' | 'secundario';
  deshabilitado?: boolean;
};

export function Boton({ texto, onPress, variante = 'principal', deshabilitado = false }: Props) {
  const secundario = variante === 'secundario';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={deshabilitado}
      onPress={onPress}
      style={[estilos.boton, secundario && estilos.secundario, deshabilitado && estilos.apagado]}
    >
      <Text style={[estilos.texto, secundario && estilos.textoSecundario]}>{texto}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  boton: {
    minHeight: altoBoton,
    paddingHorizontal: espacio.medio,
    borderRadius: radio.boton,
    borderWidth: 2,
    borderColor: colores.marca,
    backgroundColor: colores.marca,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secundario: { backgroundColor: colores.fondo },
  apagado: { opacity: 0.5 },
  texto: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.fondo },
  textoSecundario: { color: colores.marca },
});
