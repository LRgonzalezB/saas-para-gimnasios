// Casilla para escribir, con su etiqueta encima.

import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

import { colores, espacio, letras, radio, tamano } from '../tema';

type Props = {
  etiqueta: string;
  valor: string;
  onCambiar: (texto: string) => void;
  tipo?: 'texto' | 'celular' | 'contrasena' | 'numero' | 'codigo' | 'url';
};

// Qué teclado muestra el celular en cada tipo.
const AJUSTES: Record<NonNullable<Props['tipo']>, TextInputProps> = {
  texto: {},
  celular: { keyboardType: 'phone-pad' },
  contrasena: { secureTextEntry: true, autoCapitalize: 'none' },
  numero: { keyboardType: 'decimal-pad' },
  codigo: { autoCapitalize: 'none' },
  url: { keyboardType: 'url', autoCapitalize: 'none' },
};

export function Campo({ etiqueta, valor, onCambiar, tipo = 'texto' }: Props) {
  return (
    <View style={estilos.campo}>
      <Text style={estilos.etiqueta}>{etiqueta}</Text>
      <TextInput
        accessibilityLabel={etiqueta}
        value={valor}
        onChangeText={onCambiar}
        autoCorrect={false}
        style={estilos.casilla}
        {...AJUSTES[tipo]}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espacio.chico },
  etiqueta: { fontFamily: letras.fuerte, fontSize: tamano.normal, color: colores.tinta },
  casilla: {
    minHeight: 54,
    paddingHorizontal: espacio.medio,
    borderWidth: 2,
    borderColor: colores.linea,
    borderRadius: radio.boton,
    fontFamily: letras.normal,
    fontSize: 18,
    color: colores.tinta,
    backgroundColor: colores.fondo,
  },
});
